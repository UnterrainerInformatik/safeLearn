/**
 * The instance with the exam module switched on (`browser-verification`).
 *
 * A test file of its own, so it runs in its own process against an instance of
 * its own: `useExamModule()` starts that instance with `EXAM_MODULE=on` and a
 * database in a directory created for this run, on a port of its own, and the
 * harness removes the directory when the run ends however it ends. Two runs
 * in a row therefore never see each other's records.
 *
 * The same fixture page without the module is `test/checks/exam-embedding.js`.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import zlib from "node:zlib";

import {
  applicationOutput,
  applicationUrl,
  click,
  confirmByClick,
  confirmInDialog,
  consoleErrors,
  confirmPauseMs,
  eventually,
  keepEvidenceOnFailure,
  openDangerDialog,
  openPage,
  reauthenticate,
  refusalAt,
  render,
  restartApplication,
  setPreferences,
  sharedSession,
  shutdown,
  useExamModule,
  whenStill,
  whileUnanswered,
} from "./harness.js";
import { openDatabase } from "../exam/db.js";
import { importPool, poolImported } from "../exam/pool-import.js";
import { purgeUploads } from "../exam/pool-edit.js";
import { defaultPeriods, defaultStart, nextDate, offAt, parsePeriods, viennaInstant, viennaLocal, weekdayOf } from "../exam/client/periods.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";
import { barPath, barTabs, chooseInBar, chooseInMenu, createInBar, readBar, readMenus } from "./exam-bar.js";
import {
  chooseLiveFilter,
  choosePeriod,
  closeLiveDetails,
  extend,
  extensionButton,
  liveDetails,
  liveDetailsShown,
  liveFilters,
  liveFocusLog,
  liveMenu,
  liveMenuItem,
  liveMenuOffers,
  liveNote,
  liveNoteMark,
  liveNoteShown,
  liveOrder,
  liveRow,
  liveRowButton,
  openLiveNote,
  periodOf,
  periodRows,
  planMakeup,
  renameTest,
  sittingMessage,
  sittingRow,
  testMenu,
  testMenuItem,
  testMenuOffers,
} from "./exam-live.js";
import { closePreview, openPreview, poolPreview, poolRow, poolRows, poolView, poolViewLabel } from "./exam-pool.js";
import { closeGradeCell, gradeButton, gradePanel, markRow, noteField, noteMark, noticeLine, openCellNote, openGradeCell, openReleaseList, readGradeCell, releaseFromNotice, releaseSummaryText, setOverride, studentRow } from "./exam-sheet.js";
import { createClass, createCourse } from "../exam/classes.js";
import { createColumn, setResult, setSemesterGrade } from "../exam/gradebook.js";
import { createOfflineTest, createSitting, createTest, setAttendance, startSitting } from "../exam/tests.js";
import { saveAnswer, startAttempt, submitAttempt, writingView } from "../exam/attempts.js";

const run = useExamModule();
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

/** A grey PNG of `width` × `height` pixels, for an image of a size a check needs. */
function tallPng(width, height) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8-bit greyscale, no interlace
  // Each row: filter byte 0, then one grey byte per pixel.
  const rows = Buffer.alloc((width + 1) * height, 0x80);
  for (let row = 0; row < height; row++) rows[row * (width + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const fixture = "/md/test-exam-embedding.md";
const plainPage = "/md/test-md-file.md";
const absent = "/no-deployment-has-a-file-at-this-path-exam-7d1e.json";

/**
 * A request from inside the page, carrying the session's cookies. `body`, if
 * given, is sent as JSON.
 */
async function fetchAs(session, reference, { method = "GET", body } = {}) {
  return session.page.evaluate(async (address, method, body) => {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(address, {
      method,
      credentials: "include",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Not JSON - a page.
    }
    return { status: response.status, servedFrom: new URL(response.url).pathname, redirected: response.redirected, json };
  }, `${applicationUrl}${reference}`, method, body);
}

/**
 * Makes `lessons` (`{ weekday, period, label? }`) the session's own lessons
 * of a course through the route of one lesson (`course-timetable`), as the
 * whole set of one teacher's used to be set: the session is taken off its
 * other lessons in the course, a lesson left without a teacher goes, and
 * colleagues stay where they are. Answers the last answer, `{ status, json }`.
 */
async function setOwnLessons(session, courseId, lessons) {
  const me = (await fetchAs(session, "/exam/api/me")).json.username;
  const { lessons: cells } = (await fetchAs(session, `/exam/api/courses/${courseId}`)).json;
  const at = ({ weekday, period }) => `/exam/api/courses/${courseId}/lessons/${weekday}/${period}`;
  const teachersOf = (cell) => (cell?.teachers ?? []).map((teacher) => teacher.username);
  let answer = { status: 200, json: { lessons: cells } };
  const sent = async (result) => {
    assert.equal(result.status, 200, JSON.stringify(result.json));
    answer = result;
  };
  for (const cell of cells.filter((cell) => cell.mine && !lessons.some((lesson) => lesson.weekday === cell.weekday && lesson.period === cell.period))) {
    const rest = teachersOf(cell).filter((username) => username !== me);
    await sent(await fetchAs(session, at(cell), rest.length > 0 ? { method: "PUT", body: { label: cell.label, teachers: rest } } : { method: "DELETE" }));
  }
  for (const lesson of lessons) {
    const cell = cells.find((candidate) => candidate.weekday === lesson.weekday && candidate.period === lesson.period);
    await sent(await fetchAs(session, at(lesson), { method: "PUT", body: { label: lesson.label ?? null, teachers: [...new Set([...teachersOf(cell), me])] } }));
  }
  return answer;
}

/**
 * Enters `username` in the class `classId` (`class-teachers`), beside the
 * instance, in the run's database: the shared teacher sees only the classes
 * they are entered in, and the directory need not know them.
 */
function seedTeacher(classId, username) {
  const { db } = openDatabase(run.databasePath);
  try {
    enterTeacher(db, classId, username.toLowerCase());
  } finally {
    db.close();
  }
}

/**
 * Creates a class as the shared admin - creating a class is an admin's - and
 * enters `teacher` in it, so the checks of a teacher go on as before. Answers
 * what the creating request answered.
 */
async function createClassFor(teacher, yearId, body) {
  const admin = await sharedSession("admin");
  const created = await fetchAs(admin, `/exam/api/years/${yearId}/classes`, { method: "POST", body });
  if (created.status === 200) seedTeacher(created.json.id, teacher.username);
  return created;
}

/** Deletes a class as the shared admin, deleting a class being an admin's. */
async function deleteClassAsAdmin(classId) {
  return fetchAs(await sharedSession("admin"), `/exam/api/classes/${classId}`, { method: "DELETE" });
}

// A 1×1 PNG.
const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

/**
 * A trimmed Moodle export: one category, a question with an image, and one
 * without. The pool every online test of this file is assembled from
 * (`examFixture`).
 */
const pool = (lang) => `<?xml version="1.0" encoding="UTF-8"?>
<quiz>
<question type="category"><category><text>$course$/top/HTTP/${lang === "de" ? "Grundlagen" : "Basics"}</text></category></question>
<question type="multichoice"><name><text>Bild ${lang}</text></name>
  <questiontext format="html"><text><![CDATA[<p style="color: red"><img src="@@PLUGINFILE@@/image.png" alt="">${lang} picture (1 richtige Antwort)</p>]]></text>
    <file name="image.png" path="/" encoding="base64">${pixel}</file></questiontext>
  <answer fraction="100" format="html"><text><![CDATA[<p>yes ${lang}</p>]]></text></answer>
  <answer fraction="0" format="html"><text><![CDATA[<p>no ${lang}</p>]]></text></answer>
</question>
<question type="truefalse"><name><text>Wahr ${lang}</text></name>
  <questiontext format="html"><text><![CDATA[<p>${lang} statement</p>]]></text></questiontext>
  <answer fraction="100" format="moodle_auto_format"><text>true</text></answer>
  <answer fraction="0" format="moodle_auto_format"><text>false</text></answer>
</question>
</quiz>`;

/** The current year's body, as the classes' checks create it. */
const currentYear = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };

/** A username the directory does not know, on the roster of 9XGB beside the shared student. */
const gbOther = "gb-other-student";

/** The GB course's weights. */
const gbWeights = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 };

/** The German names of the two questions `pool` holds. */
const sharedQuestionNames = ["Bild de", "Wahr de"];

/**
 * The records several groups of checks share, found or created
 * (browser-verification: a group of browser checks runs on its own): the
 * current year, the class 9XGB with the shared student and `gbOther` and its
 * GB course, and the two questions of `pool` with the image of the first.
 *
 * Idempotent, so it does not matter which group calls it first, and a group
 * run alone with a name filter finds what it would have found after the
 * groups before it. Answers `{ year, gbClass, course, questions, imageId }`;
 * `questions` are the two pool questions as `/exam/api/pool/questions`
 * answers them, whatever else the pool holds by then.
 */
async function examFixture(teacher) {
  let year = (await fetchAs(teacher, "/exam/api/years")).json.current;
  if (!year) {
    const created = await fetchAs(teacher, "/exam/api/years", { method: "POST", body: currentYear });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    year = created.json;
  }

  let gbClass = (await fetchAs(teacher, `/exam/api/years/${year.id}/classes`)).json.find((c) => c.name === "9xgb");
  if (!gbClass) {
    const student = await sharedSession("student");
    const created = await createClassFor(teacher, year.id, { name: "9XGB", students: [student.username, gbOther] });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    gbClass = created.json;
  }
  let course = (await fetchAs(teacher, `/exam/api/classes/${gbClass.id}`)).json.courses.find((c) => c.subject === "GB");
  if (!course) {
    const created = await fetchAs(teacher, `/exam/api/classes/${gbClass.id}/courses`, {
      method: "POST",
      body: { subject: "GB", language: "de", weights: gbWeights },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
  }

  // The import runs beside the instance, as it does on babylon5: a second
  // connection to the run's database. A pool is imported once.
  const { db } = openDatabase(run.databasePath);
  let ids;
  let imageId;
  try {
    if (!poolImported(db)) importPool(db, pool("de"), pool("en"));
    ids = sharedQuestionNames.map((name) => db.prepare("SELECT id FROM question WHERE name_de = ?").get(name)?.id);
    assert.ok(ids.every(Boolean), `the shared pool holds ${sharedQuestionNames.join(" and ")}`);
    imageId = db.prepare("SELECT id FROM image WHERE question_id = ?").get(ids[0]).id;
  } finally {
    db.close();
  }
  const listed = (await fetchAs(teacher, "/exam/api/pool/questions")).json;
  const questions = ids.map((id) => listed.find((q) => q.id === id));
  assert.ok(questions.every(Boolean), "both shared questions are listed in the pool");
  return { year, gbClass, course, questions, imageId };
}

/** What the rendered page holds of the module, once its client had a turn. */
async function moduleTraces(page) {
  await page
    .waitForFunction(
      () => [...document.querySelectorAll(".sl-embed")].every((el) => el.dataset.slMounted === "1"),
      { timeout: 10000 }
    )
    .catch(() => {});
  return page.evaluate(() => ({
    placeholders: [...document.querySelectorAll(".sl-embed")].map((el) => ({
      kind: el.dataset.slEmbed,
      params: { ...el.dataset },
      status: el.textContent.trim(),
    })),
    notices: document.querySelectorAll(".sl-embed-notice").length,
    moduleScripts: [...document.querySelectorAll("script[src]")]
      .map((s) => s.getAttribute("src"))
      .filter((src) => src.startsWith("/exam/")),
  }));
}

/**
 * The violet frame of a page writing in full screen (exam-fullscreen-frame):
 * the computed top border and pointer events of `body::after`. Without the
 * frame the pseudo-element has no content and no border.
 */
async function frameOf(page) {
  return page.evaluate(() => {
    const style = getComputedStyle(document.body, "::after");
    return { width: style.borderTopWidth, color: style.borderTopColor, pointerEvents: style.pointerEvents, content: style.content };
  });
}
const framed = { width: "8px", color: "rgb(124, 58, 237)", pointerEvents: "none", content: '""' };
const isFramed = (frame) => frame.content !== "none" && frame.width !== "0px";

after(async () => {
  await shutdown();
  assert.ok(!existsSync(run.directory), `the run's database directory ${run.directory} should be gone after the run`);
});

describe("the instance with the exam module", () => {
  let student;
  let teacher;

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
  });

  test("starts the module against a database created for this run", () => {
    const output = applicationOutput();
    assert.match(output, /Exam module: active, database /);
    assert.ok(output.includes(run.databasePath), "the start-up log names the run's database");
    assert.match(output, /Migrated .* from schema version 0 to /, "the database was new, not one a previous run left");
    assert.ok(existsSync(run.databasePath));
    assert.ok(readdirSync(run.directory).includes("exam-backups"), "the backups sit beside the run's database");
  });

  test("answers who a session is, after the student-view downgrade", async () => {
    const asTeacher = await fetchAs(teacher, "/exam/api/me");
    assert.equal(asTeacher.status, 200);
    assert.deepEqual(asTeacher.json, { username: teacher.username.toLowerCase(), teacher: true, admin: false, periods: [], lang: "en", loc: "de-AT" });

    const asStudent = await fetchAs(student, "/exam/api/me");
    assert.deepEqual(asStudent.json, { username: student.username.toLowerCase(), teacher: false, admin: false, periods: [], lang: "en", loc: "de-AT" });

    await setPreferences(teacher, { vt: 0 });
    try {
      assert.equal((await fetchAs(teacher, "/exam/api/me")).json.teacher, false, "a teacher in student view is a student");
    } finally {
      await setPreferences(teacher, {});
    }
    assert.equal((await fetchAs(teacher, "/exam/api/me")).json.teacher, true, "and a teacher again after switching back");
  });

  test("refuses a request without a session the way every route does", async () => {
    const response = await fetch(`${applicationUrl}/exam/api/me`, { redirect: "manual" });
    assert.equal(response.status, 401);
  });

  test("shows its page to a teacher in the instance's frame, and to nobody else", async () => {
    await openPage(teacher.page, `/exam/`, "#markdown-content");
    await teacher.page.waitForFunction(() => document.body.style.display !== "none", { timeout: 45000 });
    const frame = await teacher.page.evaluate(() => ({
      title: document.title,
      topbar: document.querySelector("#topbar .topbar-title")?.textContent.trim(),
      sidebar: Boolean(document.querySelector("#sidebar")),
      heading: document.querySelector("#markdown-content h1")?.textContent,
    }));
    assert.deepEqual(frame, {
      title: "Classes and courses",
      topbar: "Classes and courses",
      sidebar: true,
      heading: "Classes and courses",
    });

    const nothing = await fetchAs(student, absent);
    assert.deepEqual(await fetchAs(student, "/exam/"), nothing, "a student finds nothing there");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.deepEqual(await fetchAs(teacher, "/exam/"), await fetchAs(teacher, absent), "nor does a teacher in student view");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("the top bar leads a teacher to the module and a student to their Exams page; module pages use the whole width", async () => {
    const buttons = async (session) => {
      await render(session, plainPage);
      return session.page.evaluate(() => [...document.querySelectorAll("#topbar a.sl-exam-button")].map((a) => a.getAttribute("href")));
    };
    assert.deepEqual(await buttons(teacher), ["/exam/"]);
    assert.deepEqual(await buttons(student), ["/exam/my"], "a student reaches their Exams page from every page");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.deepEqual(await buttons(teacher), ["/exam/my"], "in student view, what a student gets, and not the module's home");
    } finally {
      await setPreferences(teacher, {});
    }
    assert.equal(
      await teacher.page.evaluate(() => document.querySelector("#markdown-content").classList.contains("sl-wide")),
      false,
      "a content page keeps its reading column"
    );

    await openPage(teacher.page, `/exam/`, "#markdown-content");
    await teacher.page.waitForFunction(() => document.body.style.display !== "none", { timeout: 45000 });
    const wide = await teacher.page.evaluate(() => {
      const content = document.querySelector("#markdown-content");
      return { marked: content.classList.contains("sl-wide"), width: content.getBoundingClientRect().width, viewport: window.innerWidth };
    });
    assert.ok(wide.marked, "the module's page is marked wide");
    if (wide.viewport > 1200) {
      assert.ok(wide.width > 900, `the content is ${wide.width}px wide in a ${wide.viewport}px window, wider than the reading column`);
    }
  });

  test("a teacher's page mounts every element, and the client reports what it cannot show", async () => {
    await render(teacher, fixture);
    const seen = await moduleTraces(teacher.page);
    assert.deepEqual(seen.placeholders.map((p) => p.kind), ["test", "test", "gradebook"]);
    assert.equal(seen.placeholders[0].params.slTest, "embedding-fixture-test");
    assert.equal(seen.placeholders[1].params.slTest, "embedding-fixture-teacher-test");
    assert.equal(seen.placeholders[2].params.slCourse, "embedding-fixture-course");
    assert.equal(seen.notices, 0);
    assert.deepEqual(seen.moduleScripts, ["/exam/assets/exam-client.js"]);
    await teacher.page.waitForFunction(() => ![...document.querySelectorAll("sl-exam-test .sl-embed-status")].some((s) => s.textContent === "Loading…"), {
      timeout: 10000,
    });
    const tests = await teacher.page.evaluate(() => [...document.querySelectorAll("sl-exam-test")].map((el) => el.textContent.trim()));
    assert.deepEqual(tests, ["This record does not exist.", "This record does not exist."], "a test block naming no test says so in its own area");
    await teacher.page.waitForFunction(() => !document.querySelector("sl-exam-gradebook .sl-embed-status:not(.sl-embed-error)"), {
      timeout: 10000,
    });
    const gradebook = await teacher.page.evaluate(() => document.querySelector("sl-exam-gradebook").textContent.trim());
    assert.equal(gradebook, "This record does not exist.", "a gradebook naming no course says so in its own area");
  });

  test("a student's page holds the open test element only", async () => {
    await render(student, fixture);
    const seen = await moduleTraces(student.page);
    assert.deepEqual(seen.placeholders.map((p) => p.kind), ["test"], "nothing from the teacher section, no gradebook");
    assert.equal(seen.placeholders[0].params.slTest, "embedding-fixture-test");
  });

  test("a teacher in student view gets what a student gets", async () => {
    await setPreferences(teacher, { vt: 0 });
    try {
      await render(teacher, fixture);
      const seen = await moduleTraces(teacher.page);
      assert.deepEqual(seen.placeholders.map((p) => p.params.slTest), ["embedding-fixture-test"]);
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("the presentation and document views do not run elements", async () => {
    for (const view of ["presentation", "document"]) {
      await render(teacher, fixture, { view });
      const seen = await moduleTraces(teacher.page);
      assert.deepEqual(seen.placeholders, [], `the ${view} view holds no placeholder`);
      assert.equal(seen.notices, 3, `the ${view} view shows the notices instead`);
      assert.deepEqual(seen.moduleScripts, [], `the ${view} view loads no module script`);
    }
  });

  test("a page without an element does not load the module's script", async () => {
    await render(teacher, plainPage);
    assert.deepEqual((await moduleTraces(teacher.page)).moduleScripts, []);
  });

  test("the database is not retrievable over HTTP", async () => {
    const nothing = await fetchAs(teacher, absent);
    for (const reference of [
      "/data/exam.sqlite",
      "/exam/exam.sqlite",
      "/exam/assets/../db.js",
      "/exam/assets/%2e%2e/db.js",
      "/exam/migrations/001-skeleton.sql",
      "/exam/db.js",
    ]) {
      const answer = await fetchAs(teacher, reference);
      assert.ok(
        answer.status !== 200 || answer.servedFrom === nothing.servedFrom,
        `${reference} answered ${answer.status} from ${answer.servedFrom}; it must not serve a file`
      );
    }
  });
});

describe("classes and courses", () => {
  let student;
  let teacher;
  let year;
  let klass;
  let candidates;

  /**
   * The directory's class names once it holds them. The instance warms the
   * directory at start-up; until that fetch is done the module says "loading".
   */
  async function directoryClasses() {
    const deadline = Date.now() + 90000;
    for (;;) {
      const answer = await fetchAs(teacher, "/exam/api/directory/classes");
      assert.equal(answer.status, 200);
      assert.notEqual(
        answer.json.state,
        "unavailable",
        "the instance has no directory-service credentials (DIRECTORY_SERVICE_CLIENT_ID/_SECRET in .env)"
      );
      if (answer.json.ready) return answer.json.classes;
      assert.ok(Date.now() < deadline, "the directory should be loaded within 90 s");
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
  });

  test("a teacher creates the school year, and it is the current one", async () => {
    const created = await fetchAs(teacher, "/exam/api/years", {
      method: "POST",
      body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    year = created.json;
    assert.equal(year.current, true);
    const again = await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { ...year } });
    assert.equal(again.status, 409, "the same year twice is refused");
  });

  test("a roster is ticked from the demo realm's client-role class", async () => {
    const classes = await directoryClasses();
    assert.ok(classes.length > 0, "the demo realm grants at least one class as a client role");
    let name = null;
    for (const candidate of classes) {
      const answer = await fetchAs(teacher, `/exam/api/directory/classes/${candidate}`);
      if (answer.json.candidates.length > 0) {
        name = candidate;
        candidates = answer.json.candidates;
        break;
      }
    }
    assert.ok(name, `one of ${classes.join(", ")} should have a member who is not a teacher`);

    const created = await createClassFor(teacher, year.id, { name: name.toUpperCase(), students: candidates.map((c) => c.username) });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    klass = created.json;
    assert.equal(klass.name, name);
    assert.deepEqual(
      klass.roster.map((entry) => entry.username).sort(),
      candidates.map((c) => c.username).sort(),
      "exactly the ticked members"
    );
    const named = klass.roster.filter((entry) => entry.givenName || entry.familyName);
    assert.equal(named.length, candidates.filter((c) => c.givenName || c.familyName).length, "names come from the directory");
  });

  test("a teacher is never put on a roster", async () => {
    const answer = await fetchAs(teacher, `/exam/api/classes/${klass.id}/roster`, {
      method: "POST",
      body: { username: teacher.username },
    });
    assert.equal(answer.status, 400);
  });

  test("a student removed from the roster keeps their entry, marked as left", async () => {
    const username = student.username.toLowerCase();
    const added = await fetchAs(teacher, `/exam/api/classes/${klass.id}/roster`, { method: "POST", body: { username } });
    assert.equal(added.status, 200, JSON.stringify(added.json));
    const removed = await fetchAs(teacher, `/exam/api/classes/${klass.id}/roster/${username}`, { method: "DELETE" });
    assert.equal(removed.status, 200);
    const entry = removed.json.find((e) => e.username === username);
    assert.ok(entry, "the entry is still there");
    assert.ok(entry.leftAt, "and marked as left");
  });

  test("a course is created once per class and subject, however it is capitalized", async () => {
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, {
      method: "POST",
      body: { subject: "WMC", language: "en" },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const duplicate = await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, {
      method: "POST",
      body: { subject: "wmc", language: "de" },
    });
    assert.equal(duplicate.status, 409);

    const weights = { onlineTests: 50, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 10, homework: 10 };
    const saved = await fetchAs(teacher, `/exam/api/courses/${created.json.id}`, { method: "PUT", body: { weights } });
    assert.deepEqual(saved.json.weights, weights);
    const wrong = await fetchAs(teacher, `/exam/api/courses/${created.json.id}`, {
      method: "PUT",
      body: { weights: { ...weights, homework: 20 } },
    });
    assert.equal(wrong.status, 400, "weights that do not make 100 % are refused");
  });

  test("the class page draws the class for a teacher: its courses as cards first, then a quiet roster", async () => {
    await openPage(teacher.page, `/exam/classes/${klass.id}`, "sl-exam-class .sl-exam-roster");
    const seen = await teacher.page.evaluate(() => {
      const card = document.querySelector(".sl-exam-class-courses .sl-exam-course-card");
      const firstRow = document.querySelector(".sl-exam-roster tr");
      return {
        heading: document.querySelector("#markdown-content h1").textContent,
        title: document.title,
        head: document.querySelector(".sl-exam-class-head").textContent,
        rows: document.querySelectorAll(".sl-exam-roster tr").length,
        courses: [...document.querySelectorAll(".sl-exam-course-card h3")].map((h3) => h3.textContent),
        cardFirst: Boolean(card.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING),
        links: [...card.querySelectorAll(".sl-exam-course-card-links a")].map((a) => a.textContent),
        dates: [...document.querySelectorAll(".sl-exam-roster tr:not(.sl-exam-left) .sl-exam-roster-date")].map((cell) => cell.textContent),
        remove: (() => {
          const button = document.querySelector(".sl-exam-roster-remove");
          return { name: button.getAttribute("aria-label"), color: getComputedStyle(button).color };
        })(),
      };
    });
    assert.equal(seen.heading, "Class");
    assert.equal(seen.title, `${klass.name.toUpperCase()} – Class`);
    assert.ok(seen.head.includes(klass.name.toUpperCase()) && seen.head.includes("2026/27"), `the line under the heading: ${seen.head}`);
    assert.equal(seen.rows, candidates.length + 1, "the attending members and the one who left");
    assert.deepEqual(seen.courses, ["WMC"]);
    assert.equal(seen.cardFirst, true, "the course card stands above the first student");
    assert.deepEqual(seen.links, ["Gradebook", "Exams"]);
    assert.ok(seen.dates.every((date) => date === ""), `no date for students there from the start: ${seen.dates}`);
    assert.match(seen.remove.name, /^Remove /, "the remove control names the student");
    await teacher.page.hover(".sl-exam-roster-remove");
    const hovered = await teacher.page.$eval(".sl-exam-roster-remove", (button) => getComputedStyle(button).color);
    assert.notEqual(hovered, seen.remove.color, "it turns red under the pointer");
  });

  test("the directory search answers Enter, and says when nobody is found or everyone found is on the roster already", async () => {
    await openPage(teacher.page, `/exam/classes/${klass.id}`, "sl-exam-class .sl-exam-directory-search input");
    const field = ".sl-exam-directory-search input";
    const answer = async (query) => {
      await teacher.page.$eval(field, (input) => (input.value = ""));
      await teacher.page.type(field, query);
      await teacher.page.$eval(".sl-exam-directory-results", (list) => list.replaceChildren());
      await teacher.page.focus(field);
      await teacher.page.keyboard.press("Enter");
      await teacher.page.waitForSelector(".sl-exam-directory-results li", { visible: true, timeout: 20000 });
      return teacher.page.$$eval(".sl-exam-directory-results li", (items) => items.map((item) => item.dataset.username ?? item.textContent.trim()));
    };
    // The longest username is the least likely to be part of anyone else's.
    const onRoster = [...candidates].sort((a, b) => b.username.length - a.username.length)[0];
    assert.deepEqual(await answer(onRoster.username), ["Everyone found is already on the roster."], `${onRoster.username} is on the roster`);
    assert.deepEqual(await answer("zzqxjvw"), ["Nobody found."]);
  });

  test("no route of classes and courses answers a student, or a teacher in student view", async () => {
    const api = [
      ["GET", "/exam/api/years"],
      ["POST", "/exam/api/years", {}],
      ["POST", `/exam/api/years/${year.id}/current`],
      ["GET", `/exam/api/years/${year.id}/classes`],
      ["POST", `/exam/api/years/${year.id}/classes`, { name: "1xhif" }],
      ["GET", `/exam/api/classes/${klass.id}`],
      ["POST", `/exam/api/classes/${klass.id}/roster`, { username: "someone" }],
      ["DELETE", `/exam/api/classes/${klass.id}/roster/${candidates[0].username}`],
      ["POST", `/exam/api/classes/${klass.id}/names`],
      ["POST", `/exam/api/classes/${klass.id}/courses`, { subject: "X" }],
      ["GET", "/exam/api/courses/1"],
      ["PUT", "/exam/api/courses/1", { language: "de" }],
      ["GET", "/exam/api/directory/classes"],
      ["GET", `/exam/api/directory/classes/${klass.name}`],
      ["GET", "/exam/api/directory/people?q=st"],
    ];
    const pages = ["/exam/", `/exam/classes/${klass.id}`, "/exam/courses/1"];

    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const [method, reference, body] of api) {
        const answer = await fetchAs(session, reference, { method, body });
        assert.equal(answer.status, 403, `${method} ${reference} answered ${answer.status}`);
      }
      for (const reference of pages) {
        assert.deepEqual(await fetchAs(session, reference), nothing, `${reference} is not there`);
      }
    };

    await probe(student);
    await setPreferences(teacher, { vt: 0 });
    try {
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }

    const afterwards = await fetchAs(teacher, `/exam/api/classes/${klass.id}`);
    assert.equal(afterwards.json.roster.filter((e) => !e.leftAt).length, candidates.length, "nothing a refused request asked for happened");
    assert.equal(afterwards.json.courses.length, 1);
  });

  test("taking a student off the roster is done by one click and offers to undo it, never a browser dialog", async () => {
    const page = teacher.page;
    const dialogs = [];
    const onDialog = (dialog) => {
      dialogs.push(dialog.type());
      dialog.dismiss().catch(() => {});
    };
    page.on("dialog", onDialog);
    try {
      const username = candidates[0].username;
      await openPage(page, `/exam/classes/${klass.id}`, "#markdown-content");
      // The row by its username cell.
      const button = `::-p-xpath(//table[contains(@class,"sl-exam-roster")]//tr[td[2]=${JSON.stringify(username)}]//button[contains(@class,"sl-exam-roster-remove")])`;
      const attending = async () => (await fetchAs(teacher, `/exam/api/classes/${klass.id}`)).json.roster.find((e) => e.username === username && !e.leftAt);
      const gone = () =>
        page.waitForFunction(
          (name) => [...document.querySelectorAll(".sl-exam-roster tr")].some((tr) => tr.children[1]?.textContent === name && tr.classList.contains("sl-exam-left")),
          { timeout: 10000 },
          username
        );
      const before = await attending();
      await click(page, button, { timeout: 20000 });
      await gone();
      assert.equal(await attending(), undefined, "one click does it");
      assert.match(await page.$eval(".sl-exam-undo-notice .sl-exam-undo-text", (text) => text.textContent), / taken off the roster\.$/, "the page says so");
      await click(page, ".sl-exam-undo-notice .sl-exam-undo");
      await page.waitForSelector(button, { timeout: 10000 });
      assert.deepEqual(await attending(), before, "undone, the entry is the one it was");
      await click(page, button);
      await gone();
      assert.equal(await attending(), undefined, "taken off for good");
      assert.deepEqual(dialogs, [], "no browser dialog");
    } finally {
      page.off("dialog", onDialog);
    }
  });

  test("adding students one after the other keeps the list of missing members open, without reloading the page", async () => {
    const page = teacher.page;
    // The student taken off above is missing again. A second one, where the
    // realm's class has one, is taken off by the API; otherwise one who was
    // never on the roster is added by username after the first.
    const first = candidates[0].username;
    const second = candidates[1]?.username;
    if (second) {
      const removed = await fetchAs(teacher, `/exam/api/classes/${klass.id}/roster/${second}`, { method: "DELETE" });
      assert.equal(removed.status, 200, JSON.stringify(removed.json));
    }
    await openPage(page, `/exam/classes/${klass.id}`, "sl-exam-class details summary");
    await page.evaluate(() => {
      window.slRosterMarker = true;
      document.querySelector("sl-exam-class details").open = true;
    });
    const attendingRow = (name) => [...document.querySelectorAll(".sl-exam-roster tr")].some((tr) => tr.children[1]?.textContent === name && !tr.classList.contains("sl-exam-left"));
    for (const username of [first, second].filter(Boolean)) {
      await click(page, `sl-exam-class details li[data-username=${JSON.stringify(username)}] button`);
      await page.waitForFunction(attendingRow, { timeout: 10000 }, username);
      const state = await page.evaluate((name) => ({
        marker: window.slRosterMarker === true,
        open: document.querySelector("sl-exam-class details")?.open ?? null,
        offered: !!document.querySelector(`sl-exam-class li[data-username="${name}"]`),
      }), username);
      assert.equal(state.marker, true, "the page was not reloaded");
      assert.equal(state.offered, false, "the added student is no longer offered");
      if (state.open !== null) assert.equal(state.open, true, "the list of missing members stays open");
    }
    const roster = (await fetchAs(teacher, `/exam/api/classes/${klass.id}`)).json.roster;
    const dialog = await page.evaluate(() => {
      // A new class's dialog with 60 members to tick: the list scrolls, Create stays in view.
      const dialog = document.createElement("dialog");
      dialog.className = "sl-exam-dialog sl-exam";
      const list = document.createElement("ul");
      list.className = "sl-exam-checklist sl-exam-checklist-long";
      for (let i = 0; i < 60; i++) list.append(Object.assign(document.createElement("li"), { textContent: `Student ${i}` }));
      const create = Object.assign(document.createElement("button"), { textContent: "Create" });
      dialog.append(list, create);
      document.body.append(dialog);
      dialog.showModal();
      const box = create.getBoundingClientRect();
      const answer = { scrolls: list.scrollHeight > list.clientHeight, createVisible: box.top >= 0 && box.bottom <= window.innerHeight };
      dialog.close();
      dialog.remove();
      return answer;
    });
    assert.deepEqual(dialog, { scrolls: true, createVisible: true }, "the long checklist scrolls and Create stays reachable");
    assert.ok([first, second].filter(Boolean).every((name) => roster.some((entry) => entry.username === name && !entry.leftAt)), "both are on the roster");
  });
});

describe("the gradebook", () => {
  const fixturePage = "/md/test-exam-gradebook.md";
  const gbWeights = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 };
  const other = "gb-other-student";
  let student;
  let teacher;
  let year;
  let klass;
  let course;
  let test1;
  let entry;

  /** The student's GB course in their own results. */
  async function ownResults(session = student) {
    const answer = await fetchAs(session, "/exam/api/my/results");
    assert.equal(answer.status, 200);
    return { answer, gb: answer.json.courses.find((c) => c.subject === "GB") };
  }

  /** The row of `username` in the course's sheet for `semester`. */
  async function overviewRow(username, semester = "ws") {
    const answer = await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${semester}`);
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    return answer.json.students.find((row) => row.username === username);
  }

  /**
   * A column of the course, created through the API; a test, short test or
   * homework released at once (column-grade-release), since these checks are
   * about what a released column shows. `{ released: false }` keeps it open.
   */
  async function addColumn(body, { released = true } = {}) {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    if (!released || created.json.released !== false) return created.json;
    const answer = await fetchAs(teacher, `/exam/api/assessments/${created.json.id}/release`, { method: "PUT" });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    return answer.json;
  }

  /** One student's result in one column, through the API. */
  function putResult(column, username, body) {
    return fetchAs(teacher, `/exam/api/assessments/${column.id}/results/${username}`, { method: "PUT", body });
  }

  /** Opens the course's sheet for `semester` as a teacher, once the client drew it. */
  async function openSheet(semester = "ws") {
    await openPage(teacher.page, `/exam/courses/${course.id}/gradebook?semester=${semester}`, ".sl-exam-sheet");
  }

  /** The selector of a student's field in a column of the sheet. */
  const field = (column, username) => `input.sl-exam-cell[data-assessment="${column.id}"][data-student="${username}"]`;

  /** Opens a column's dialog by choosing its header in the sheet. */
  async function openColumnDialog(column) {
    const head = `th[data-column="${column.id}"] button.sl-exam-column-edit`;
    await teacher.page.waitForSelector(head, { timeout: 20000 });
    await click(teacher.page, head);
    await teacher.page.waitForSelector("dialog[open] input[name=name]", { timeout: 5000 });
  }

  /** A column's header in the sheet: its name, day and maximum as shown, and its tooltip. */
  function columnHeader(column) {
    return teacher.page.$eval(`th[data-column="${column.id}"]`, (th) => ({
      lines: [...th.querySelectorAll(".sl-exam-column-name, .sl-exam-column-day, .sl-exam-column-max")].map((line) => line.textContent),
      title: th.title,
    }));
  }

  /** Replaces a field's value as a teacher would - select it, type, leave it - and waits for the save. */
  async function enter(selector, text) {
    const page = teacher.page;
    await page.focus(selector);
    await page.evaluate((s) => document.querySelector(s).select(), selector);
    if (text === "") await page.keyboard.press("Backspace");
    else await page.keyboard.type(text);
    await page.keyboard.press("Tab");
    await settled(selector);
  }

  /** Waits until a field is no longer being saved. */
  async function settled(selector) {
    await teacher.page.waitForFunction((s) => !document.querySelector(s).classList.contains("is-saving"), { timeout: 10000 }, selector);
  }

  /** The focused field's student and column, or null when the focus is not in a result field. */
  function focused() {
    return teacher.page.evaluate(() => {
      const element = document.activeElement;
      return element?.classList.contains("sl-exam-cell") ? { student: element.dataset.student, column: Number(element.dataset.assessment), value: element.value } : null;
    });
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    // The class the fixture page names, with the shared student and one
    // username the directory does not know, and its GB course.
    ({ year, gbClass: klass, course } = await examFixture(teacher));
  });

  test("the shared records are found the second time, not created again", async () => {
    const count = async () => ({
      years: (await fetchAs(teacher, "/exam/api/years")).json.years?.length ?? null,
      classes: (await fetchAs(teacher, `/exam/api/years/${year.id}/classes`)).json.length,
      questions: (await fetchAs(teacher, "/exam/api/pool/questions")).json.length,
    });
    const first = await examFixture(teacher);
    const before = await count();
    const second = await examFixture(teacher);
    const ids = (shared) => [shared.year.id, shared.gbClass.id, shared.course.id, shared.questions.map((q) => q.id), shared.imageId];
    assert.deepEqual(ids(second), ids(first), "the same records");
    assert.deepEqual(ids(first), ids({ year, gbClass: klass, course, questions: first.questions, imageId: first.imageId }), "the ones this group's setup got");
    assert.deepEqual(await count(), before, "and nothing new");
  });

  test("results in columns become a proposal, end to end", async () => {
    const username = student.username.toLowerCase();
    const date = year.startsOn;
    test1 = await addColumn({ kind: "test", name: "1st test", date, maxPoints: 24 });
    const round = await addColumn({ kind: "plusminus", date });
    const homework = await addColumn({ kind: "homework", name: "Essay", date });
    assert.equal(round.name, date, "a column without a name is named by its date");
    for (const [column, who, body] of [
      [test1, username, { points: 18 }],
      [round, username, { mark: "+" }],
      [homework, username, { percent: 90 }],
      [test1, other, { points: 6 }],
    ]) {
      const answer = await putResult(column, who, body);
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
    }

    const row = await overviewRow(username);
    assert.deepEqual(row.results[test1.id], { value: 0.75, points: 18 }, "17/24-style points are kept");
    assert.equal(row.results[round.id].grade, 1, "a participation + is the grade 1");
    assert.equal(row.categories.manualTests.fraction, 0.75);
    assert.ok(Math.abs(row.categories.participation.fraction - 0.94) < 1e-9, "at the middle of grade 1's band");
    assert.equal(row.categories.homework.fraction, 0.9);
    assert.equal(row.categories.onlineTests, undefined, "no online test yet, so the category is left out");
    // (30 × 0.75 + 15 × 0.94 + 15 × 0.9) / 60
    assert.ok(Math.abs(row.proposal.fraction - 0.835) < 1e-9, `the proposal is ${row.proposal.fraction}`);
    assert.equal(row.proposal.grade, 2);
    assert.equal(row.effective, 2);
    assert.equal((await overviewRow(other)).effective, 5);

    const record = await fetchAs(teacher, `/exam/api/courses/${course.id}/students/${username}`);
    entry = record.json.entries.find((e) => e.columnId === test1.id);
    assert.deepEqual([entry.points, entry.maxPoints, entry.grade, entry.name], [18, 24, 2, "1st test"]);

    assert.equal((await putResult(test1, "not-on-the-roster", { points: 1 })).status, 400, "only a student on the roster gets a result");
    assert.equal((await putResult(test1, username, { points: 30 })).status, 400, "nor more points than the maximum");
    const batch = await fetchAs(teacher, `/exam/api/courses/${course.id}/entries`, {
      method: "POST",
      body: { entries: [{ username, kind: "test", fraction: 1, date }] },
    });
    assert.ok(!(batch.status === 200 && batch.json !== null), "the batch route is gone");
    assert.equal((await overviewRow(username)).entries, 3, "and recorded nothing");
  });

  test("the student sees their proposal, then the override instead, and the feedback but never the private note", async () => {
    const username = student.username.toLowerCase();
    let { gb } = await ownResults();
    assert.ok(gb, "the student's results list the course");
    assert.deepEqual([gb.semesters.ws.grade, gb.semesters.ws.overridden], [2, false]);
    assert.ok(Math.abs(gb.semesters.ws.fraction - 0.835) < 1e-9);
    assert.ok(gb.entries.some((e) => e.name === "1st test" && e.date === year.startsOn), "a result carries its column's name and date");

    const grade = (body) =>
      fetchAs(teacher, `/exam/api/courses/${course.id}/grades/${username}/ws`, { method: "PUT", body });
    assert.equal((await grade({ override: 1, privateNote: "PRIVATE parents called" })).status, 200);
    ({ gb } = await ownResults());
    assert.deepEqual([gb.semesters.ws.grade, gb.semesters.ws.fraction, gb.semesters.ws.overridden, gb.semesters.ws.feedback], [1, null, true, null]);
    const row = await overviewRow(username);
    assert.deepEqual([row.proposal.grade, row.override, row.privateNote, row.effective], [2, 1, "PRIVATE parents called", 1], "teachers see both");

    await grade({ feedback: "strong oral exam" });
    const answer = await fetchAs(student, "/exam/api/my/results");
    assert.ok(!JSON.stringify(answer.json).includes("PRIVATE"), "the student's answer never holds the private note");
    ({ gb } = await ownResults());
    assert.equal(gb.semesters.ws.feedback, "strong oral exam", "saving the feedback alone keeps override and private note");
    assert.equal(gb.semesters.ws.grade, 1);
    assert.equal((await grade({ comment: "old client" })).status, 400, "the retired comment field is refused");

    await openPage(student.page, `/exam/my`, "#markdown-content");
    await student.page.waitForFunction(() => document.querySelector(".sl-exam-results"), { timeout: 20000 });
    const page = await student.page.evaluate(() => document.querySelector(".sl-exam-results").textContent);
    assert.match(page, /GB – 9XGB/);
    assert.match(page, /grade 1/);
    assert.match(page, /strong oral exam/);
    assert.doesNotMatch(page, /PRIVATE/, "the page never shows the private note");
    assert.match(page, /1st test/, "the result is shown by its column's name");
    const rows = await student.page.$$eval(".sl-exam-results .sl-exam-entries tbody tr:not(.sl-exam-result-note-row)", (all) => all.map((tr) => [tr.cells[tr.cells.length - 1].textContent, tr.dataset.tone ?? null]));
    const expected = (grade) => (/^[1-5]$/.test(grade) ? `grade-${grade}` : null);
    assert.ok(rows.length > 0, "the results are listed");
    for (const [grade, tone] of rows) assert.equal(tone, expected(grade), `a result graded "${grade}" carries the tone of its grade`);
    assert.ok(rows.some(([grade, tone]) => grade === "2" && tone === "grade-2"), "the 1st test's 2 is dark green");
  });

  test("a student reaches nobody else's data and no teacher route, nor does a teacher in student view", async () => {
    const api = [
      ["GET", `/exam/api/courses/${course.id}/gradebook`],
      ["GET", `/exam/api/courses/${course.id}/students/${other}`],
      ["POST", `/exam/api/courses/${course.id}/assessments`, { kind: "test", date: year.startsOn }],
      ["PUT", `/exam/api/assessments/${test1.id}`, { name: "renamed" }],
      ["DELETE", `/exam/api/assessments/${test1.id}`],
      ["PUT", `/exam/api/assessments/${test1.id}/results/${other}`, { points: 24 }],
      ["DELETE", `/exam/api/assessments/${test1.id}/results/${other}`],
      ["PUT", `/exam/api/courses/${course.id}/grades/${other}/ws`, { override: 1 }],
      ["GET", `/exam/api/courses/${course.id}/scale`],
      ["PUT", `/exam/api/courses/${course.id}/scale`, { thresholds: { 1: 10, 2: 8, 3: 6, 4: 4 } }],
      ["GET", "/exam/api/course-lookup?class=9xgb&subject=GB"],
      ["GET", `/exam/api/courses/${course.id}/columns/${test1.id}/evaluation`],
    ];
    const pages = [`/exam/courses/${course.id}/gradebook`, `/exam/courses/${course.id}/students/${other}`, `/exam/scale?course=${course.id}`];
    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const [method, reference, body] of api) {
        const answer = await fetchAs(session, reference, { method, body });
        assert.equal(answer.status, 403, `${method} ${reference} answered ${answer.status}`);
      }
      for (const reference of pages) {
        assert.deepEqual(await fetchAs(session, reference), nothing, `${reference} is not there`);
      }
      // The one route of a student's own takes no username; naming one changes nothing.
      for (const reference of [`/exam/api/my/results?username=${other}`, `/exam/api/my/results?user=${other}`]) {
        const answer = await fetchAs(session, reference);
        assert.equal(answer.status, 200);
        assert.ok(!JSON.stringify(answer.json).includes(other), `${reference} mentions ${other}`);
      }
    };

    await probe(student);
    await setPreferences(teacher, { vt: 0 });
    try {
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }

    const after = await fetchAs(teacher, `/exam/api/courses/${course.id}/students/${other}`);
    assert.deepEqual(after.json.entries.map((e) => [e.name, e.points]), [["1st test", 6]], "nothing a refused request asked for happened");
    assert.equal(after.json.semesters.ws.override, null);
    assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}/scale`)).json[0].minPercent, 88);
    const evaluation = await fetchAs(teacher, `/exam/api/courses/${course.id}/columns/${test1.id}/evaluation`);
    assert.equal(evaluation.status, 200, "a teacher gets the evaluation the student was refused");
    assert.equal(evaluation.json.column.name, "1st test");
    assert.ok(evaluation.json.results >= 1, `the evaluation counts ${evaluation.json.results} results`);
  });

  test("the page's elements: the results for everyone, the gradebook for a teacher only", async () => {
    const drawn = async (session, selectors) => {
      await session.page.waitForFunction(
        (selectors) => selectors.every((selector) => document.querySelector(selector)),
        { timeout: 20000 },
        selectors
      );
      return session.page.evaluate(() => ({
        kinds: [...document.querySelectorAll(".sl-embed")].map((el) => el.dataset.slEmbed),
        results: document.querySelector(".sl-exam-results")?.textContent ?? "",
        gradebookRows: document.querySelectorAll(".sl-exam-gradebook tbody tr").length,
        bar: Boolean(document.querySelector(".sl-exam-bar")),
      }));
    };

    await render(student, fixturePage);
    const asStudent = await drawn(student, [".sl-exam-results"]);
    assert.deepEqual(asStudent.kinds, ["results"]);
    assert.match(asStudent.results, /grade 1/);
    assert.match(asStudent.results, /18\/24/, "the result as it was entered");

    await render(teacher, fixturePage);
    const asTeacher = await drawn(teacher, [".sl-exam-results", ".sl-exam-gradebook"]);
    assert.deepEqual(asTeacher.kinds, ["results", "gradebook"]);
    assert.equal(asTeacher.gradebookRows, 2, "the student and the one the directory does not know");
    assert.match(asTeacher.results, /no results for you/, "a teacher is on no roster");
    assert.equal(asTeacher.bar, false, "an embedded element brings no module bar");

    await setPreferences(teacher, { vt: 0 });
    try {
      await render(teacher, fixturePage);
      const inStudentView = await drawn(teacher, [".sl-exam-results"]);
      assert.deepEqual(inStudentView.kinds, ["results"], "no gradebook in student view");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("the sheet: the + of a category adds a column, and the category heading spans its columns", async () => {
    await openSheet();
    const heading = () =>
      teacher.page.evaluate(() => {
        const cell = [...document.querySelectorAll(".sl-exam-sheet .sl-exam-category")].find((th) => th.textContent.startsWith("Manual tests"));
        return { span: cell.colSpan, heads: document.querySelectorAll(".sl-exam-sheet .sl-exam-column-head[data-column]").length };
      });
    assert.equal((await heading()).span, 1, "one manual test so far");
    assert.equal(
      await teacher.page.evaluate(() => document.querySelectorAll(".sl-exam-sheet .sl-exam-category button.sl-exam-add").length),
      3,
      "a + for manual tests, participation and homework, none for online tests, nothing of short tests, presentations and projects at 0 %"
    );
    assert.deepEqual(
      await teacher.page.evaluate(() => {
        const cell = [...document.querySelectorAll(".sl-exam-sheet .sl-exam-category")].find((th) => th.textContent.startsWith("Online tests ("));
        return cell
          ? [...document.querySelectorAll(".sl-exam-sheet .sl-exam-column-head")].filter((th) => th.textContent === "–" && th.title === "no tests yet").length
          : null;
      }),
      1,
      "online tests keep their heading with the weight before any test is written, in a narrow placeholder"
    );

    await click(teacher.page, 'button.sl-exam-add[aria-label="Add a column to Manual tests"]');
    await teacher.page.waitForSelector("dialog[open] input[name=name]");
    await teacher.page.type("dialog[open] input[name=name]", "2nd test");
    await teacher.page.type("dialog[open] input[name=maxPoints]", "20");
    await click(teacher.page, "dialog[open] button[type=submit]");
    await teacher.page.waitForFunction(
      () => [...document.querySelectorAll("th.sl-exam-column-head")].some((th) => th.title.split("\n")[0] === "2nd test"),
      { timeout: 10000 }
    );
    assert.equal((await heading()).span, 2, "the heading spans both manual tests");

    const columns = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns;
    const added = columns.find((c) => c.name === "2nd test");
    assert.ok(added, "the column exists");
    assert.deepEqual([added.kind, added.maxPoints], ["test", 20]);
    assert.deepEqual(columns.map((c) => c.category), ["manualTests", "manualTests", "participation", "homework"], "grouped by category in the config sheet's order");
  });

  test("the sheet: deleting a column with a result asks in a dialog that names it, never by a browser dialog", async () => {
    const column = await addColumn({ kind: "test", name: "To be deleted", date: year.startsOn, maxPoints: 10 });
    assert.equal((await putResult(column, other, { points: 5 })).status, 200);
    const dialogs = [];
    const onDialog = (dialog) => {
      dialogs.push(dialog.type());
      dialog.dismiss().catch(() => {});
    };
    teacher.page.on("dialog", onDialog);
    try {
      await openSheet();
      await openColumnDialog(column);
      const button = "dialog[open] .sl-exam-delete-column";
      assert.equal(await teacher.page.$eval(button, (b) => b.textContent), "Delete this column");
      const exists = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.some((c) => c.id === column.id);
      await confirmInDialog(teacher.page, button, {
        between: async (said) => {
          assert.deepEqual(said, {
            title: "Delete the column “To be deleted”?",
            losses: ["1 result"],
            note: "This cannot be undone.",
            confirm: "Delete 1 result",
            focused: "Cancel",
          });
          assert.equal(await exists(), true, "opening the dialog deletes nothing");
        },
      });
      await teacher.page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, `th[data-column="${column.id}"]`);
      assert.equal(await exists(), false, "confirming it deletes");
      assert.deepEqual(dialogs, [], "no browser dialog");
    } finally {
      teacher.page.off("dialog", onDialog);
    }
  });

  test("the sheet: a typed result is stored as it changes, emptying removes it, a refused value leaves the stored one", async () => {
    await openSheet();
    const columns = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns;
    const test2 = columns.find((c) => c.name === "2nd test");
    const target = field(test2, other);

    await enter(target, "15");
    let row = await overviewRow(other);
    assert.deepEqual(row.results[test2.id], { value: 0.75, points: 15 }, "stored without any save action");
    const shown = (await readGradeCell(teacher.page, other)).proposal;
    assert.ok(shown.startsWith(String(row.proposal.grade)), `the row's proposal follows: ${shown}`);
    assert.equal(await teacher.page.evaluate((s) => document.querySelector(s).classList.contains("is-saved"), target), true);

    await enter(target, "25");
    const refused = await teacher.page.evaluate((s) => {
      const input = document.querySelector(s);
      return { marked: input.classList.contains("is-refused"), value: input.value };
    }, target);
    assert.equal(refused.marked, true, "the field is marked as refused");
    assert.match(await refusalAt(teacher.page, target), /maximum/, "with the reason");
    assert.equal(refused.value, "25", "and keeps what was typed");
    assert.deepEqual((await overviewRow(other)).results[test2.id], { value: 0.75, points: 15 }, "the stored result is unchanged");

    await enter(target, "");
    row = await overviewRow(other);
    assert.equal(row.results[test2.id], undefined, "emptying the field removes the result");
  });

  test("the sheet: the override is chosen in the grade cell's popover, saved as it changes, marked in the cell, and one row at a time is marked", async () => {
    await openSheet();
    const before = await overviewRow(other);
    assert.equal((await readGradeCell(teacher.page, other)).overridden, false, "no override mark without an override");
    await setOverride(teacher.page, other, 3);
    const row = await overviewRow(other);
    assert.deepEqual([row.override, row.effective], [3, 3]);
    const cell = await readGradeCell(teacher.page, other);
    assert.equal(cell.grade, "3", "the cell shows the override, large");
    assert.equal(cell.overridden, true, "with the override mark");
    assert.match(cell.title, /Override: 3/, "and hovering names the override");
    assert.match(cell.title, new RegExp(`^Proposal: ${before.proposal ? before.proposal.grade : "–"}`), "and the proposal");
    assert.match(cell.label, /overridden/, "the mark is named, not only coloured");
    await setOverride(teacher.page, other, "");
    assert.equal((await overviewRow(other)).override, null);
    assert.equal((await readGradeCell(teacher.page, other)).overridden, false, "removing it removes the mark");

    const username = student.username.toLowerCase();
    await markRow(teacher.page, username);
    await markRow(teacher.page, other);
    const marked = await teacher.page.evaluate(() => [...document.querySelectorAll(".sl-exam-sheet tr.is-marked")].map((tr) => tr.dataset.student));
    assert.deepEqual(marked, [other], "only the second row is marked");
  });

  test("the sheet: a row takes its grade's colour, uncoloured without a grade, and follows every save without a reload", async () => {
    const username = student.username.toLowerCase();
    const tone = (who) => teacher.page.evaluate((w) => document.querySelector(`tr[data-student="${w}"]`).dataset.tone ?? null, who);
    const grade = (who, override) => fetchAs(teacher, `/exam/api/courses/${course.id}/grades/${who}/ws`, { method: "PUT", body: { override } });
    try {
      assert.equal((await overviewRow(other)).effective, 5);
      await grade(username, 2);
      await openSheet();
      assert.deepEqual([await tone(other), await tone(username)], ["grade-5", "grade-2"], "a 5 is red, a 2 dark green");

      // The sticky cells carry the tint like the cells that scroll; the marked row shows its own colour and keeps the stripe.
      const colours = await teacher.page.evaluate((red, green) => {
        const cells = (who) => document.querySelector(`tr[data-student="${who}"]`).cells;
        const background = (cell) => getComputedStyle(cell).backgroundColor;
        return {
          sticky: background(cells(red)[0]),
          scrolling: background(cells(red)[cells(red).length - 1]),
          green: background(cells(green)[0]),
          stripe: getComputedStyle(cells(red)[0]).boxShadow,
        };
      }, other, username);
      assert.equal(colours.sticky, colours.scrolling, "the sticky name cell has the row's tint");
      assert.notEqual(colours.sticky, "rgb(255, 255, 255)", "not the sticky cells' white");
      assert.notEqual(colours.sticky, colours.green, "red and green differ");
      assert.match(colours.stripe, /inset/, "with a stripe on its left edge");
      await markRow(teacher.page, other);
      const marked = await teacher.page.evaluate((red) => {
        const cell = document.querySelector(`tr[data-student="${red}"]`).cells[0];
        return { background: getComputedStyle(cell).backgroundColor, stripe: getComputedStyle(cell).boxShadow };
      }, other);
      assert.equal(marked.background, "rgb(223, 239, 252)", "the marked row's highlight wins over the tint");
      assert.match(marked.stripe, /inset/, "and the stripe stays");

      await grade(username, 3);
      await openSheet();
      assert.equal(await tone(username), "grade-3", "a 3 is yellow");
      const tints = await teacher.page.evaluate(() => {
        const probe = document.createElement("tr");
        document.querySelector(".sl-exam-sheet tbody").append(probe);
        const tint = (grade) => {
          probe.dataset.tone = `grade-${grade}`;
          return getComputedStyle(probe).getPropertyValue("--sl-exam-tone-bg").trim();
        };
        const all = [1, 2, 3, 4, 5].map(tint);
        probe.remove();
        return all;
      });
      assert.equal(new Set(tints).size, 5, `five grades, five tints: ${tints}`);

      await setOverride(teacher.page, other, 4);
      assert.equal(await tone(other), "grade-4", "an override from 5 to 4 turns the red to orange at once");
      await setOverride(teacher.page, other, "");
      assert.equal(await tone(other), "grade-5", "and taking it back brings it back");

      await enter(field(test1, other), "24");
      assert.equal(await tone(other), "grade-1", "a saved result recolours the row without a reload");

      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${test1.id}/results/${other}`, { method: "DELETE" })).status, 200);
      await openSheet();
      assert.equal((await overviewRow(other)).effective, null);
      assert.equal(await tone(other), null, "a student without results is not coloured");
    } finally {
      await putResult(test1, other, { points: 6 });
      await grade(username, 1);
    }
  });

  test("the sheet: the leading columns keep their place while the sheet scrolls sideways", async () => {
    await openSheet();
    const measureLefts = () => ({
      sticky: [...document.querySelectorAll(".sl-exam-sheet tbody tr:first-child [data-sticky]")].map((cell) => Math.round(cell.getBoundingClientRect().left)),
      field: Math.round(document.querySelector(".sl-exam-sheet tbody tr:first-child input.sl-exam-cell").getBoundingClientRect().left),
    });
    const lefts = () => teacher.page.evaluate(measureLefts);
    // A narrow wrapper, so the sheet is wider than the room it has.
    await teacher.page.evaluate(() => {
      document.querySelector(".sl-exam-scroll").style.maxWidth = "420px";
    });
    await teacher.page.waitForFunction(() => {
      const wrapper = document.querySelector(".sl-exam-scroll");
      return wrapper.scrollWidth > wrapper.clientWidth;
    });
    await whenStill(teacher.page, measureLefts);
    const before = await lefts();
    // The demo class is below the fifth year, so the sheet has no Matura toggle (the Matura candidates suite covers it).
    assert.equal(before.sticky.length, 2, "name and grade");
    const scrolled = await teacher.page.evaluate(() => {
      const wrapper = document.querySelector(".sl-exam-scroll");
      wrapper.scrollLeft = 200;
      return wrapper.scrollLeft;
    });
    assert.ok(scrolled > 0, "the scrollbar belongs to the sheet");
    // A sticky cell's offset is laid out after the scroll, not in the same instant.
    await whenStill(teacher.page, measureLefts);
    const after = await lefts();
    after.sticky.forEach((left, index) => assert.ok(Math.abs(left - before.sticky[index]) <= 2, `column ${index} moved from ${before.sticky[index]} to ${left}`));
    assert.ok(before.field - after.field >= scrolled - 2, "the result columns scrolled");
    assert.equal(await teacher.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "the page itself does not scroll sideways");
  });

  test("the sheet: the arrow keys move between results, save the field left and never change a grade; participation takes + o - as 1, 3, 5", async () => {
    await openSheet();
    const username = student.username.toLowerCase();
    const { columns, students } = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const [first, second] = students.map((row) => row.username);
    const test2 = columns.find((c) => c.name === "2nd test");
    const round = columns.find((c) => c.kind === "plusminus");
    const page = teacher.page;

    // Down and up along a column; the field left is saved.
    await page.focus(field(test2, first));
    await page.evaluate((s) => document.querySelector(s).select(), field(test2, first));
    await page.keyboard.type("12");
    await page.keyboard.press("ArrowDown");
    assert.deepEqual(await focused(), { student: second, column: test2.id, value: "" });
    await settled(field(test2, first));
    assert.deepEqual((await overviewRow(first)).results[test2.id], { value: 0.6, points: 12 }, "moving saved the field left");
    await page.keyboard.press("ArrowUp");
    assert.equal((await focused()).student, first);
    await page.keyboard.press("ArrowUp");
    assert.equal((await focused()).student, first, "at the sheet's edge the focus stays");

    // Inside a typed value the arrows move the cursor; at its end they move on.
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("17.5");
    await page.keyboard.press("ArrowLeft");
    assert.deepEqual(await focused(), { student: second, column: test2.id, value: "17.5" }, "the cursor moved inside the value");
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.part), "note", "right at the end goes into the cell's note first");
    await page.keyboard.press("ArrowRight");
    const secondMark = await page.evaluate((s) => document.querySelector(s).value, field(round, second));
    assert.deepEqual(await focused(), { student: second, column: round.id, value: secondMark }, "right at the end crosses into participation");
    await settled(field(test2, second));
    assert.equal((await overviewRow(second)).results[test2.id].points, 17.5);
    await page.keyboard.press("ArrowLeft");
    assert.equal((await focused()).column, test2.id, "left from a participation field arrived at goes back");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    assert.equal((await focused()).column, round.id, "and right again from a value arrived at, through its empty note");

    // Participation down the list: a shortcut shows as its grade once saved,
    // and an arrow never changes it.
    const shown = (who) => page.evaluate((s) => document.querySelector(s).value, field(round, who));
    const grades = async () => [(await overviewRow(first)).results[round.id].grade, (await overviewRow(second)).results[round.id].grade];
    for (const [typed, expected] of [
      [["+", "o"], [1, 3]],
      [["-", "2"], [5, 2]],
    ]) {
      await page.keyboard.press("ArrowUp");
      await page.keyboard.type(typed[0]);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.type(typed[1]);
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowDown");
      await settled(field(round, first));
      await settled(field(round, second));
      await page.waitForFunction((s, text) => document.querySelector(s).value === text, { timeout: 5000 }, field(round, first), String(expected[0]));
      assert.deepEqual(await grades(), expected, `${typed.join(" and ")} are saved as the grades ${expected.join(" and ")}`);
      assert.deepEqual([await shown(first), await shown(second)], expected.map(String), "and shown as them");
      assert.deepEqual(await focused(), { student: second, column: round.id, value: String(expected[1]) }, "the arrows left the grade as saved");
    }
    assert.ok([first, second].includes(username));
  });

  test("the sheet: a cell's note opens in a popover at the focused cell, the arrows and Enter move through it, the sheet keeps its width, and the student sees the note", async () => {
    const page = teacher.page;
    const homework = await addColumn({ kind: "homework", name: "Greeting service", date: year.startsOn, maxPoints: 10 });
    const late = await addColumn({ kind: "homework", name: "Late lab", date: year.startsOn });
    const { students } = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const [first, second] = students.map((row) => row.username);
    const username = student.username.toLowerCase();
    const note = noteField;
    const mark = noteMark;
    const visible = (selector) => page.$eval(selector, (element) => element.offsetParent !== null && !element.hidden);
    const open = () => page.$$eval(".sl-exam-sheet .sl-exam-note-popover", (popovers) => popovers.map((popover) => popover.closest("tr").dataset.student));
    const width = () => page.$eval(".sl-exam-sheet", (table) => Math.round(table.getBoundingClientRect().width));
    // How far the frame scrolls sideways beyond what it shows.
    const overflow = () => page.$eval(".sl-exam-sheet-frame", (frame) => Math.max(0, frame.scrollWidth - Math.max(frame.clientWidth, frame.querySelector(".sl-exam-sheet").getBoundingClientRect().width)));
    const active = () => page.evaluate(() => ({ part: document.activeElement?.dataset.part ?? "result", student: document.activeElement?.dataset.student, value: document.activeElement?.value }));
    const stored = async (who) => (await overviewRow(who)).notes?.[homework.id];
    try {
      await openSheet();
      assert.deepEqual(await open(), [], "no note field before a cell asks for one");
      assert.equal(await page.$$eval(".sl-exam-sheet textarea.sl-exam-note", (areas) => areas.length), 0, "and none waiting in the cells");

      // A value, right into the note, a note, down to the next student's note.
      await page.focus(field(homework, first));
      await page.evaluate((s) => document.querySelector(s).select(), field(homework, first));
      assert.deepEqual(await open(), [], "a cell without a note opens nothing while its result is entered");
      await page.keyboard.type("9");
      await page.keyboard.press("ArrowRight");
      assert.deepEqual(await active(), { part: "note", student: first, value: "" });
      assert.deepEqual(await open(), [first], "the popover beside the focused cell");
      await page.keyboard.type("You forgot GreetingService.java (-1)");
      await page.keyboard.press("ArrowDown");
      assert.deepEqual(await active(), { part: "note", student: second, value: "" });
      assert.deepEqual(await open(), [second], "the first student's popover is closed");
      assert.equal(await eventually(() => stored(first), "You forgot GreetingService.java (-1)"), "You forgot GreetingService.java (-1)");
      assert.equal((await overviewRow(first)).results[homework.id].points, 9, "both saved without a further action");
      assert.equal(await visible(mark(homework, first)), true, "the first student's cell shows the note mark");

      // Enter in a note is a line break; up on its second line stays in it.
      await page.keyboard.type("Line one");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Line two");
      await page.keyboard.press("ArrowUp");
      assert.deepEqual(await active(), { part: "note", student: second, value: "Line one\nLine two" }, "two lines, and the focus stayed");

      // Escape: saved, closed, back in the result field.
      await page.keyboard.press("Escape");
      assert.deepEqual(await focused(), { student: second, column: homework.id, value: "" });
      assert.deepEqual(await open(), [], "the popover is closed");
      assert.equal(await eventually(() => stored(second), "Line one\nLine two"), "Line one\nLine two");

      // Reading the note while entering the result: the popover shows it, the focus stays in the field.
      await page.focus(field(late, first));
      assert.deepEqual(await open(), [], "a cell without a note leaves no popover open");
      // The row is marked now; the popover adds nothing to the sheet's width.
      const wide = await width();
      await page.focus(field(homework, first));
      assert.deepEqual(await open(), [first], "a noted cell opens its note beside the result field");
      assert.equal(await page.$eval(note(homework, first), (area) => area.value), "You forgot GreetingService.java (-1)");
      assert.equal((await active()).part, "result", "the focus stays in the result field");
      assert.equal(await width(), wide, "the sheet is as wide as before");
      assert.ok((await overflow()) <= 2, "and the popover does not widen what scrolls");
      await page.keyboard.press("ArrowDown");
      assert.deepEqual(await open(), [second], "down to the next noted cell moves the popover");
      assert.deepEqual([await visible(mark(homework, first)), await visible(mark(homework, second))], [true, true]);
      assert.equal(await page.$eval(mark(homework, first), (button) => button.title), "You forgot GreetingService.java (-1)", "hovering the mark shows the note");

      // Enter in a result field saves it and moves down.
      await page.focus(field(homework, first));
      await page.evaluate((s) => document.querySelector(s).select(), field(homework, first));
      await page.keyboard.type("8");
      await page.keyboard.press("Enter");
      assert.deepEqual(await focused(), { student: second, column: homework.id, value: "" });
      await settled(field(homework, first));
      assert.equal((await overviewRow(first)).results[homework.id].points, 8);

      // A click on a mark opens the note field.
      await page.focus(field(late, first));
      await click(page, mark(homework, first));
      assert.deepEqual(await active(), { part: "note", student: first, value: "You forgot GreetingService.java (-1)" });

      // The student sees their note, and a column holding only a note for them.
      const own = username === first ? "You forgot GreetingService.java (-1)" : "Line one\nLine two";
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}/notes/${late.id}/${username}`, { method: "PUT", body: { text: "Not handed in, due Friday" } })).status, 200);
      const { gb } = await ownResults();
      assert.deepEqual(
        gb.entries.filter((e) => [homework.id, late.id].includes(e.columnId)).map((e) => [e.name, e.points, e.note]),
        [
          ["Greeting service", username === first ? 8 : null, own],
          ["Late lab", null, "Not handed in, due Friday"],
        ]
      );
      assert.ok(!JSON.stringify(gb).includes(username === first ? "Line one" : "GreetingService"), "nobody else's note");
      await openPage(student.page, `/exam/my`, "#markdown-content");
      await student.page.waitForFunction(() => document.querySelector(".sl-exam-results .sl-exam-result-note"), { timeout: 20000 });
      const shown = await student.page.$$eval(".sl-exam-results .sl-exam-result-note-row", (rows) =>
        rows.map((tr) => ({ entry: tr.previousElementSibling.cells[0].textContent, result: tr.previousElementSibling.cells[3].textContent, note: tr.textContent, lines: getComputedStyle(tr.querySelector("p")).whiteSpace }))
      );
      assert.deepEqual(shown.find((n) => n.entry === "Late lab"), { entry: "Late lab", result: "–", note: "Not handed in, due Friday", lines: "pre-line" });
      assert.equal(shown.find((n) => n.entry === "Greeting service")?.note, own);

      // Removing a note: emptied and left, it is gone, and so is its mark.
      await openSheet();
      const removed = await openCellNote(page, homework, second);
      await page.$eval(removed, (area) => area.select());
      await page.keyboard.press("Backspace");
      await page.keyboard.press("Tab");
      assert.equal(await eventually(() => stored(second), undefined), undefined);
      assert.equal(await visible(mark(homework, second)), false, "the mark is gone");
      assert.equal((await overviewRow(second)).results[homework.id], undefined, "the value is unchanged");
    } finally {
      for (const column of [homework, late]) await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
    }
  });

  test("the sheet: a test in points shows its grade, its points field in the marked row only", async () => {
    const page = teacher.page;
    const quiz = await addColumn({ kind: "test", name: "Graded points", date: year.startsOn, maxPoints: 24 });
    const inPercent = await addColumn({ kind: "test", name: "Graded percent", date: year.startsOn });
    const { students } = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const [first, second] = students.map((row) => row.username);
    const cellOf = (column, who) => `td[data-column="${column.id}"]:has(${field(column, who)})`;
    // What a cell shows: its grade and the grade's hover, whether its field is
    // visible, and whether its row is marked.
    const shown = (column, who) =>
      page.$eval(cellOf(column, who), (cell) => {
        const grade = cell.querySelector(".sl-exam-points-grade");
        const input = cell.querySelector("input.sl-exam-cell");
        return {
          grade: grade?.textContent ?? null,
          title: grade?.title ?? null,
          field: input.getBoundingClientRect().width > 4 ? input.value : null,
          marked: cell.closest("tr").classList.contains("is-marked"),
        };
      });
    try {
      assert.equal((await putResult(quiz, first, { points: 17 })).status, 200);
      assert.equal((await putResult(inPercent, first, { percent: 75 })).status, 200);
      await openSheet();

      // Unmarked: the grade alone, the points and percentage on hover. Scale 88/75/63/50: 17/24 = 70.8 % is a 3.
      const read = await shown(quiz, first);
      assert.deepEqual([read.grade, read.field, read.marked], ["3", null, false], "an unmarked row shows the grade alone");
      assert.match(read.title, /^17\/24 · 70[.,]8\s?%$/, "hovering it shows the points and the percentage");
      assert.equal((await shown(quiz, second)).grade, "", "a cell without a result shows no grade");
      const percentCell = await shown(inPercent, first);
      assert.deepEqual([percentCell.grade, percentCell.field], [null, "75"], "a column in percent shows its result as before");

      // A click on the grade marks the row: the points field and the grade beside it.
      await click(page, `${cellOf(quiz, first)} .sl-exam-points-grade`);
      assert.deepEqual(await focused(), { student: first, column: quiz.id, value: "17" }, "the click went into the points field");
      const marked = await shown(quiz, first);
      assert.deepEqual([marked.grade, marked.field, marked.marked], ["3", "17", true], "the marked row shows the points field and the grade");

      // 19/24 = 79.2 % is a 2; the down arrow saves it and moves into the next row's points field.
      await page.evaluate((s) => document.querySelector(s).select(), field(quiz, first));
      await page.keyboard.type("19");
      await page.keyboard.press("ArrowDown");
      assert.deepEqual(await focused(), { student: second, column: quiz.id, value: "" }, "the down arrow reached the next row's points field");
      await settled(field(quiz, first));
      assert.equal((await overviewRow(first)).results[quiz.id].points, 19, "the points are saved");
      const left = await eventually(() => shown(quiz, first), (cell) => cell.grade === "2");
      assert.deepEqual([left.grade, left.field, left.marked], ["2", null, false], "the row left shows the new grade alone, without a reload");
      const next = await shown(quiz, second);
      assert.deepEqual([next.field, next.marked], ["", true], "the next row shows its points field");
    } finally {
      await fetchAs(teacher, `/exam/api/assessments/${quiz.id}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/assessments/${inPercent.id}`, { method: "DELETE" });
    }
  });

  test("the sheet: a noted cell's popover is about 40 characters wide and shows all its lines while the points are entered, and only the focused cell's is open", async () => {
    const page = teacher.page;
    const quiz = await addColumn({ kind: "test", name: "Note sizing", date: year.startsOn, maxPoints: 24 });
    const { students } = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const [first, second] = students.map((row) => row.username);
    const text = "Task 1 fine\nTask 2 missing a test\nTask 3 off by one\nOtherwise great.";
    const note = (who) => noteField(quiz, who);
    // A note field's box in units of its own font: width in ch, height in lines.
    const box = (who) =>
      page.$eval(note(who), (area) => {
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;visibility:hidden;width:1ch;height:1lh;font:inherit";
        area.parentElement.append(probe);
        const unit = probe.getBoundingClientRect();
        probe.remove();
        const rect = area.getBoundingClientRect();
        return { ch: rect.width / unit.width, lines: rect.height / unit.height };
      });
    // The popover stands beside its cell: not over the cells of the same column below it.
    const beside = (who) =>
      page.$eval(note(who), (area) => {
        const popover = area.closest(".sl-exam-popover").getBoundingClientRect();
        const cell = area.closest("td").getBoundingClientRect();
        return popover.left >= cell.right - 1 || popover.right <= cell.left + 1;
      });
    try {
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}/notes/${quiz.id}/${first}`, { method: "PUT", body: { text } })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}/notes/${quiz.id}/${second}`, { method: "PUT", body: { text } })).status, 200);
      await openSheet();

      // Outside the marked row a points test shows its grade; a click on it goes into the points field.
      await click(page, `td[data-column="${quiz.id}"]:has(${field(quiz, first)}) .sl-exam-points-grade`);
      assert.equal(await page.$eval(field(quiz, first), (input) => input.closest("tr").classList.contains("is-marked")), true, "the row is marked");
      const open = await box(first);
      assert.ok(open.ch > 38 && open.ch < 44, `about 40 characters wide: ${open.ch.toFixed(1)}ch`);
      assert.ok(open.lines >= 4, `all four lines: ${open.lines.toFixed(2)} lines`);
      assert.equal(await beside(first), true, "beside the cell");
      assert.equal(await page.$(note(second)), null, "the other rows' notes stay closed");
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.part ?? "result"), "result", "the focus stayed in the points field");

      // Down the column: the popover moves with the focus.
      await page.keyboard.press("ArrowDown");
      assert.deepEqual(await focused(), { student: second, column: quiz.id, value: "" });
      assert.ok((await box(second)).lines >= 4, "the next row's note shows its lines");
      assert.equal(await page.$(note(first)), null, "the previous row's note is closed");
    } finally {
      await fetchAs(teacher, `/exam/api/assessments/${quiz.id}`, { method: "DELETE" });
    }
  });

  test("the year view shows the winter grade beside the year proposal, combined by the winter share", async () => {
    const username = student.username.toLowerCase();
    // The course was created without a share (40 %); 50 % keeps the year proposal at (0.94 + 0.70) / 2.
    assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { winterShare: 50 } })).status, 200);
    const summer = await addColumn({ kind: "test", name: "summer test", date: year.summerStartsOn });
    assert.equal((await putResult(summer, username, { percent: 70 })).status, 200);
    const row = await overviewRow(username, "ss");
    // The winter semester is overridden to 1 (its band's middle, 94 %), the summer's own fraction is 0.70.
    assert.deepEqual(row.winter, { grade: 1, overridden: true });
    assert.ok(Math.abs(row.proposal.fraction - 0.82) < 1e-9, `the year proposal is ${row.proposal.fraction}`);
    assert.equal(row.proposal.grade, 2);

    await openSheet("ss");
    const seen = await teacher.page.evaluate((who) => ({
      leading: [...document.querySelectorAll(".sl-exam-sheet thead th[data-sticky]")].map((th) => [th.textContent, th.title]),
      winter: document.querySelector(`tr[data-student="${who}"] .sl-exam-winter`).textContent,
      columns: [...document.querySelectorAll("th.sl-exam-column-head:has(> .sl-exam-column-edit)")].map((th) => th.title.split("\n")[0]),
    }), username);
    assert.deepEqual(
      seen.leading,
      [
        ["Student", ""],
        ["Winter", ""],
        ["Grade", "Grade: proposal, override, private note and feedback"],
      ],
      "the winter grade before the one grade cell, short headings with their long form on hover"
    );
    assert.equal(seen.winter, "1 (override)");
    const proposal = (await readGradeCell(teacher.page, username)).proposal;
    assert.ok(proposal.startsWith("2 ("), proposal);
    assert.deepEqual(seen.columns, ["summer test"], "the summer semester's columns only");

    const share = await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { winterShare: 100 } });
    assert.equal(share.status, 200);
    assert.ok(Math.abs((await overviewRow(username, "ss")).proposal.fraction - 0.94) < 1e-9, "a new share recalculates the year");
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { winterShare: 50 } });
  });

  test("the config sheet saves its weights as they change, only while they add up to 100 %", async () => {
    const original = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 };
    await openPage(teacher.page, `/exam/courses/${course.id}`, ".sl-exam-config input");
    const setWeight = async (label, value) => {
      const selector = `.sl-exam-config input[aria-label="${label}"]`;
      await teacher.page.focus(selector);
      await teacher.page.evaluate((s) => document.querySelector(s).select(), selector);
      await teacher.page.keyboard.type(value);
      await teacher.page.keyboard.press("Tab");
      await teacher.page.waitForFunction(() => !document.querySelector(".sl-exam-config").classList.contains("is-saving"));
    };
    const stored = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.weights;
    try {
      await setWeight("Manual tests", "40");
      assert.deepEqual(await stored(), original, "nothing is saved at 110 %");
      assert.match(await teacher.page.evaluate(() => document.querySelector(".sl-exam").textContent), /Together 110 %/, "the sum is shown");
      await setWeight("Participation", "5");
      assert.deepEqual(await stored(), { ...original, manualTests: 40, participation: 5 }, "saved once they are back at 100 %");
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: original } });
    }
  });

  test("the sheet: a column's header is its name, cut after two lines, with day and maximum below, its details on hover, and the whole cell opens its dialog", async () => {
    const date = year.startsOn;
    const [y, m, d] = date.split("-");
    const quiz = await addColumn({ kind: "test", name: "Header check", date, maxPoints: 24 });
    const round = await addColumn({ kind: "plusminus", date });
    const percent = await addColumn({ kind: "homework", name: "In percent", date });
    const long = await addColumn({ kind: "homework", name: "HÜ 4 Fetch, Promises and the event loop", date });
    await setPreferences(teacher, { lang: "en", loc: "en-GB" });
    try {
      await openSheet();
      assert.deepEqual(await columnHeader(quiz), { lines: ["Header check", `${d}/${m}`, "/24"], title: `Header check\n${d}/${m}/${y}\nout of 24 points` }, "the name, then day and maximum");
      assert.deepEqual(await columnHeader(round), { lines: [`${d}/${m}`], title: `${d}/${m}/${y}` }, "the date once, not the ISO name above it");
      assert.deepEqual(await columnHeader(percent), { lines: ["In percent", `${d}/${m}`], title: `In percent\n${d}/${m}/${y}\nin percent` });
      // A long name: two lines at most, cut off, the column no wider than about twelve characters, the whole name on hover.
      const clamp = await teacher.page.$eval(`th[data-column="${long.id}"]`, (th) => {
        const name = th.querySelector(".sl-exam-column-name");
        const line = parseFloat(getComputedStyle(name).lineHeight);
        const probe = document.createElement("span");
        probe.style.cssText = "position:absolute;visibility:hidden;width:1ch;font:inherit";
        name.append(probe);
        const ch = probe.getBoundingClientRect().width;
        probe.remove();
        return { lines: name.getBoundingClientRect().height / line, cut: name.scrollHeight > name.clientHeight + 1, ch: th.getBoundingClientRect().width / ch, title: th.title.split("\n")[0] };
      });
      assert.ok(clamp.lines <= 2.1 && clamp.cut, `two lines, cut off: ${JSON.stringify(clamp)}`);
      assert.ok(clamp.ch <= 15, `about twelve characters wide: ${clamp.ch.toFixed(1)}ch`);
      assert.equal(clamp.title, "HÜ 4 Fetch, Promises and the event loop");
      assert.equal(
        await teacher.page.$eval(`th[data-column="${quiz.id}"] button`, (button) => button.getAttribute("aria-label")),
        "Edit the column Header check",
        "the name is in the button's accessible label"
      );

      // The participation round has one line beside the test's two: its
      // button covers the cell, and the cell's empty bottom-right corner
      // opens the round's dialog. The test's two lines stay inside its cell.
      const boxes = await teacher.page.$eval(`th[data-column="${round.id}"]`, (th) => {
        // Inside the table's own scroller, whose edge may cut the cell off.
        th.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const cell = th.getBoundingClientRect();
        const testCell = document.querySelector("th.sl-exam-column-head:has(> .sl-exam-column-edit) .sl-exam-column-max")?.closest("th");
        const corner = document.elementFromPoint(cell.right - 3, cell.bottom - 3);
        return {
          cell: [cell.left, cell.top, cell.right, cell.bottom],
          hit: corner === th.querySelector("button"),
          testHeight: testCell?.getBoundingClientRect().height,
          testOverflow: testCell ? testCell.querySelector("button").getBoundingClientRect().bottom - testCell.getBoundingClientRect().bottom : null,
        };
      });
      assert.ok(boxes.hit, "the cell's corner is the button");
      assert.ok(boxes.testOverflow <= 0, `the test's maximum stays inside its header: ${boxes.testOverflow}px over`);
      assert.ok(Math.abs(boxes.cell[3] - boxes.cell[1] - boxes.testHeight) <= 1, "the round's cell is as tall as a test's");
      await teacher.page.mouse.click(boxes.cell[2] - 3, boxes.cell[3] - 3);
      await teacher.page.waitForSelector("dialog[open] input[name=name]", { timeout: 5000 });
      assert.equal(await teacher.page.$eval("dialog[open] h3", (h3) => h3.textContent), "Edit column: Participation");
      await click(teacher.page, "dialog[open] .sl-exam-column-close");
      assert.equal(
        await teacher.page.$eval(`th[data-column="${quiz.id}"]`, (th) => th.querySelectorAll("input, sl-date-input").length),
        0,
        "no field in a header"
      );
    } finally {
      await setPreferences(teacher, {});
      for (const column of [quiz, round, percent, long]) await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
    }
  });

  test("the sheet: the column dialog for + and for a column follows light and dark mode", async () => {
    const column = await addColumn({ kind: "homework", name: "Dark check", date: year.startsOn, maxPoints: 10 });
    const page = teacher.page;
    const setDark = (dark) =>
      page.evaluate((on) => {
        for (const element of document.querySelectorAll("body, #markdown-content")) element.classList.toggle("dark-mode", on);
      }, dark);
    /** The open dialog's and its name field's colours, with whether each background is dark. */
    const colours = () =>
      page.evaluate(() => {
        const brightness = (colour) => {
          const [r, g, b] = colour.match(/[\d.]+/g).map(Number);
          return (r * 299 + g * 587 + b * 114) / 1000;
        };
        const look = (element) => {
          const style = getComputedStyle(element);
          return { background: style.backgroundColor, color: style.color, dark: brightness(style.backgroundColor) < 128, lightText: brightness(style.color) >= 128 };
        };
        return { dialog: look(document.querySelector("dialog[open]")), input: look(document.querySelector("dialog[open] input[name=name]")) };
      });
    const openers = {
      "+": async () => {
        await click(page, 'button.sl-exam-add[aria-label="Add a column to Homework"]');
        await page.waitForSelector("dialog[open] input[name=name]", { timeout: 5000 });
        return "dialog[open] .sl-exam-column-cancel";
      },
      "a column": async () => {
        await openColumnDialog(column);
        return "dialog[open] .sl-exam-column-close";
      },
    };
    try {
      await openSheet();
      for (const [which, open] of Object.entries(openers)) {
        const seen = {};
        for (const dark of [false, true]) {
          await setDark(dark);
          const close = await open();
          seen[dark ? "dark" : "light"] = await colours();
          await click(page, close);
          await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 });
        }
        for (const part of ["dialog", "input"]) {
          const { light, dark } = { light: seen.light[part], dark: seen.dark[part] };
          assert.deepEqual([light.dark, light.lightText], [false, false], `${which}, light: the ${part} is light with dark text (${light.background}, ${light.color})`);
          assert.deepEqual([dark.dark, dark.lightText], [true, true], `${which}, dark: the ${part} is dark with light text (${dark.background}, ${dark.color})`);
          assert.notEqual(light.background, dark.background, `${which}: the ${part}'s background differs between the modes`);
          assert.notEqual(light.color, dark.color, `${which}: the ${part}'s text colour differs between the modes`);
        }
      }
    } finally {
      await setDark(false);
      await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
    }
  });

  test("the sheet: a column's dialog renames it and changes its maximum as they change, and refuses a maximum below a result", async () => {
    const column = await addColumn({ kind: "test", name: "Rename me", date: year.startsOn, maxPoints: 24 });
    assert.equal((await putResult(column, other, { points: 20 })).status, 200);
    const stored = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.find((c) => c.id === column.id);
    const page = teacher.page;
    /** Replaces the text of the dialog's field `name`, leaves it and waits for its save. */
    const retype = async (name, text) => {
      const selector = `dialog[open] input[name=${name}]`;
      await page.focus(selector);
      await page.evaluate((s) => document.querySelector(s).select(), selector);
      await page.keyboard.type(text);
      await page.keyboard.press("Tab");
      await settled(selector);
      const marks = await page.$eval(selector, (input) => ({ saved: input.classList.contains("is-saved"), refused: input.classList.contains("is-refused") }));
      return { ...marks, reason: await refusalAt(page, selector) };
    };
    try {
      await openSheet();
      await openColumnDialog(column);
      assert.equal(await page.$eval("dialog[open] input[name=maxPoints]", (input) => input.value), "24");

      assert.equal((await retype("name", "Rename me (group A)")).saved, true, "the name is saved as it changes");
      assert.equal((await stored()).name, "Rename me (group A)");

      const refused = await retype("maxPoints", "18");
      assert.equal(refused.refused, true, "a maximum below a result is refused at the field");
      assert.match(refused.reason, /20/, `with the reason: ${refused.reason}`);
      assert.equal((await stored()).maxPoints, 24, "and the column keeps its maximum");

      assert.equal((await retype("maxPoints", "30")).saved, true);
      assert.equal((await stored()).maxPoints, 30);
      assert.deepEqual((await overviewRow(other)).results[column.id], { value: 20 / 30, points: 20 }, "the result follows the new maximum");

      await click(page, "dialog[open] .sl-exam-column-close");
      await page.waitForFunction(
        (id) => document.querySelector(`th[data-column="${id}"]`)?.title.split("\n")[0] === "Rename me (group A)",
        { timeout: 10000 },
        column.id
      );
      assert.equal(await page.$("dialog[open]"), null, "the dialog is closed");
      assert.deepEqual((await columnHeader(column)).lines.at(-1), "/30", "the sheet shows the new maximum");
    } finally {
      await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
    }
  });

  test("the sheet: a short test is added through its own +, stands between manual tests and participation, and counts in its category", async () => {
    const page = teacher.page;
    let quiz;
    // Short tests are at 0 % in this course, and so hidden, until given a weight.
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: { ...gbWeights, shortTests: 10, participation: 5 } } });
    try {
      await openSheet();
      await click(page, 'button.sl-exam-add[aria-label="Add a column to Short tests"]');
      await page.waitForSelector("dialog[open] input[name=name]");
      assert.equal(await page.$eval("dialog[open] h3", (h3) => h3.textContent), "New column: Short tests");
      await page.type("dialog[open] input[name=name]", "Quiz 1");
      await page.type("dialog[open] input[name=maxPoints]", "6");
      await click(page, "dialog[open] button[type=submit]");
      await page.waitForFunction(
        () => [...document.querySelectorAll("th.sl-exam-column-head")].some((th) => th.title.split("\n")[0] === "Quiz 1"),
        { timeout: 10000 }
      );
      quiz = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.find((c) => c.name === "Quiz 1");
      assert.deepEqual([quiz.kind, quiz.category, quiz.maxPoints], ["shorttest", "shortTests", 6]);

      const order = await page.evaluate(() => [...document.querySelectorAll(".sl-exam-sheet .sl-exam-category")].map((th) => th.textContent.replace(/ \(.*$/, "")));
      assert.deepEqual(order.slice(0, 5), ["Online tests", "Manual tests", "Short tests", "Participation", "Homework"], "the config sheet's order");

      await enter(field(quiz, other), "5");
      const row = await overviewRow(other);
      assert.deepEqual(row.results[quiz.id], { value: 5 / 6, points: 5 });
      assert.equal(row.categories.shortTests.fraction, 5 / 6, "in the short-test category");
    } finally {
      if (quiz) await fetchAs(teacher, `/exam/api/assessments/${quiz.id}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
    }
  });

  /** The category headings of the sheet, without their weights. */
  function categoryOrder() {
    return teacher.page.evaluate(() => [...document.querySelectorAll(".sl-exam-sheet .sl-exam-category")].map((th) => th.textContent.replace(/ \(.*$/, "")));
  }

  /** Puts presentations and projects in use, taking their weight from participation and homework. */
  const inUse = { ...gbWeights, presentations: 10, projects: 10, participation: 5, homework: 5 };

  test("the sheet: a presentation is added through its +, takes a grade from 1 to 5 and refuses a 6", async () => {
    const page = teacher.page;
    let talk;
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: inUse } });
    try {
      await openSheet();
      await click(page, 'button.sl-exam-add[aria-label="Add a column to Presentations"]');
      await page.waitForSelector("dialog[open] input[name=name]");
      assert.equal(await page.$eval("dialog[open] h3", (h3) => h3.textContent), "New column: Presentations");
      assert.equal(await page.$("dialog[open] input[name=maxPoints]"), null, "a presentation asks for no maximum");
      await page.type("dialog[open] input[name=name]", "Referat Git");
      await click(page, "dialog[open] button[type=submit]");
      await page.waitForFunction(() => [...document.querySelectorAll("th.sl-exam-column-head")].some((th) => th.title.split("\n")[0] === "Referat Git"), { timeout: 10000 });
      talk = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.find((c) => c.name === "Referat Git");
      assert.deepEqual([talk.kind, talk.category, talk.maxPoints], ["presentation", "presentations", null]);
      const order = await categoryOrder();
      assert.deepEqual(order.slice(0, 3), ["Online tests", "Manual tests", "Presentations"], "presentations after the tests, short tests hidden");

      await enter(field(talk, other), "2");
      const row = await overviewRow(other);
      assert.equal(row.results[talk.id].grade, 2);
      assert.ok(Math.abs(row.categories.presentations.fraction - 0.815) < 1e-9, `the middle of grade 2's band: ${row.categories.presentations.fraction}`);
      assert.equal(await page.$eval(field(talk, other), (input) => input.value), "2", "the field shows the grade");

      await enter(field(talk, other), "6");
      assert.equal(await page.$eval(field(talk, other), (input) => input.classList.contains("is-refused")), true, "a 6 is refused at the field");
      assert.equal((await overviewRow(other)).results[talk.id].grade, 2, "and the stored grade stays");
    } finally {
      if (talk) await fetchAs(teacher, `/exam/api/assessments/${talk.id}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
    }
  });

  test("the sheet: a project is a group of its +/− columns and its end grade, and goes with them after a second click", async () => {
    const page = teacher.page;
    const columns = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns;
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: inUse } });
    try {
      await openSheet();
      assert.equal(await page.$$eval(".sl-exam-sheet thead tr", (rows) => rows.length), 2, "no project, no third heading row");
      await click(page, 'button.sl-exam-add[aria-label="Add a column to Projects"]');
      await page.waitForSelector("dialog[open] input[name=name]");
      assert.equal(await page.$eval("dialog[open] h3", (h3) => h3.textContent), "New project");
      await page.type("dialog[open] input[name=name]", "Webshop");
      await click(page, "dialog[open] button[type=submit]");
      await page.waitForSelector("th.sl-exam-project", { timeout: 10000 });
      for (const name of ["Sprint 1", "Sprint 2"]) {
        await click(page, 'th.sl-exam-project button.sl-exam-add[aria-label="Add a +/− column to Webshop"]');
        await page.waitForSelector("dialog[open] input[name=name]");
        assert.equal(await page.$eval("dialog[open] h3", (h3) => h3.textContent), "New +/− column: Webshop");
        await page.type("dialog[open] input[name=name]", name);
        await click(page, "dialog[open] button[type=submit]");
        await page.waitForFunction((n) => [...document.querySelectorAll("th.sl-exam-column-head")].some((th) => th.title.split("\n")[0] === n), { timeout: 10000 }, name);
      }
      const all = await columns();
      const project = all.find((c) => c.kind === "project");
      const marks = all.filter((c) => c.projectId === project.id);
      assert.deepEqual(marks.map((c) => c.name), ["Sprint 1", "Sprint 2"]);

      const layout = await page.evaluate(() => ({
        rows: document.querySelectorAll(".sl-exam-sheet thead tr").length,
        span: document.querySelector("th.sl-exam-project").colSpan,
        heads: [...document.querySelectorAll(".sl-exam-sheet thead tr.sl-exam-project-columns th")].map((th) => th.textContent),
      }));
      assert.deepEqual(layout, { rows: 3, span: 3, heads: [layout.heads[0], layout.heads[1], "Grade"] }, "its marks, then its end grade, under one heading");
      assert.deepEqual((await categoryOrder()).slice(1, 4), ["Manual tests", "Presentations", "Projects"]);

      await page.focus(field(marks[0], other));
      await page.keyboard.press("-");
      await settled(field(marks[0], other));
      await enter(field(project, other), "1");
      const row = await overviewRow(other);
      assert.deepEqual(row.results[marks[0].id], { value: 0, points: null });
      assert.ok(Math.abs(row.categories.projects.fraction - 0.94) < 1e-9, "the end grade counts, the − does not");

      // The counts in the dialog are the sheet's as it was loaded, as for any column.
      await openSheet();
      await click(page, "th.sl-exam-project button.sl-exam-project-edit");
      await page.waitForSelector("dialog[open] .sl-exam-delete-project");
      assert.equal(await page.$eval("dialog[open] h3", (h3) => h3.textContent), "Edit the project Webshop");
      const button = "dialog[open] .sl-exam-delete-project";
      await confirmInDialog(page, button, {
        between: async (said) => {
          assert.deepEqual([said.losses, said.confirm], [["2 results", "2 +/− columns"], "Delete 2 results"]);
          assert.ok((await columns()).some((c) => c.id === project.id), "opening the dialog deletes nothing");
        },
      });
      await page.waitForFunction(() => !document.querySelector("th.sl-exam-project"), { timeout: 10000 });
      assert.deepEqual((await columns()).filter((c) => c.category === "projects"), [], "the project and its +/− columns are gone");
      assert.equal(await page.$$eval(".sl-exam-sheet thead tr", (rows) => rows.length), 2);
    } finally {
      for (const column of (await columns()).filter((c) => c.kind === "project")) await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
    }
  });

  test("a category at 0 % leaves the sheet and is back at its weight; the config sheet says how many columns it hides", async () => {
    const page = teacher.page;
    try {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: { ...gbWeights, homework: 0, participation: 30 } } });
      await openSheet();
      assert.ok(!(await categoryOrder()).includes("Homework"), "no homework group");
      assert.equal(await page.$('button.sl-exam-add[aria-label="Add a column to Homework"]'), null, "and no + for it");
      const hidden = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.columnCounts.homework;
      assert.ok(hidden > 0, "the course holds homework columns");
      await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-config input");
      const notes = await page.$$eval(".sl-exam-config tr", (rows) => rows.map((row) => [row.cells[0].textContent, row.querySelector(".sl-exam-hidden-columns").textContent.trim()]));
      assert.equal(notes.length, 7, "every category on the config sheet");
      assert.deepEqual(notes.find(([label]) => label === "Homework"), ["Homework", hidden === 1 ? "1 column hidden" : `${hidden} columns hidden`]);
      assert.deepEqual(notes.filter(([, note]) => note).length, 1, "only where a category at 0 % holds columns");

      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
      await openSheet();
      assert.ok((await categoryOrder()).includes("Homework"), "back with its weight");
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
    }
  });

  test("the form for a new offline test offers only the categories in use, and is not offered without one", async () => {
    const page = teacher.page;
    const open = async () => {
      await openPage(page, `/exam/tests?course=${course.id}`, ".sl-exam-tests-course");
    };
    try {
      await open();
      await click(page, ".sl-exam-tests-new-offline");
      await page.waitForSelector("select[name=gradebookKind]");
      assert.deepEqual(await page.$$eval("select[name=gradebookKind] option", (options) => options.map((o) => o.value)), ["test"], "short tests are at 0 %");
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: { ...gbWeights, manualTests: 0, participation: 45 } } });
      await open();
      assert.equal(await page.$(".sl-exam-tests-new-offline"), null, "neither in use: no new offline test");
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { weights: gbWeights } });
    }
  });
});

describe("the dense sheet", () => {
  // A class of 22 with 15 columns, as a teacher's sheet in December looks
  // (gradebook-dense-sheet): seeded beside the instance, with names, so the
  // short names and the long ones show.
  const roster = [
    ["lukas.aigner", "Lukas", "Aigner"],
    ["anna.berger", "Anna", "Berger"],
    ["sophie.bauer", "Sophie", "Bauer"],
    ["maximilian.eder", "Maximilian", "Eder"],
    ["leonie.fischer", "Leonie", "Fischer"],
    ["david.gruber", "David", "Gruber"],
    ["marie.haas", "Marie", "Haas"],
    ["tobias.hofer", "Tobias", "Hofer"],
    ["emma.huber", "Emma", "Huber"],
    ["jonas.kainz", "Jonas", "Kainz"],
    ["laura.lechner", "Laura", "Lechner"],
    ["felix.leitner", "Felix", "Leitner"],
    ["hannah.mayr", "Hannah", "Mayr"],
    ["paul.moser", "Paul", "Moser"],
    ["julia.pichler", "Julia", "Pichler"],
    ["simon.reiter", "Simon", "Reiter"],
    ["katharina.schwarz", "Katharina", "Schwarz"],
    ["elias.steiner", "Elias", "Steiner"],
    ["nina.wagner", "Nina", "Wagner"],
    ["alexander.wimmer-hohenauer", "Alexander", "Wimmer-Hohenauer"],
    ["mia.winkler", "Mia", "Winkler"],
    ["theo.zach", "Theo", "Zach"],
  ];
  const columns = [
    { kind: "homework", name: "HÜ 1 Fetch-API", maxPoints: 10 },
    { kind: "plusminus", name: "Mitarbeit Okt" },
    { kind: "test", name: "1. Test HTTP", maxPoints: 48 },
    { kind: "homework", name: "HÜ 2 Express-Router" },
    { kind: "shorttest", name: "LZK REST", maxPoints: 12 },
    { kind: "presentation", name: "Referat Web-APIs" },
    { kind: "plusminus", name: "Mitarbeit Nov" },
    { kind: "homework", name: "HÜ 3 Async/Await", maxPoints: 10 },
    { kind: "shorttest", name: "LZK Promises", maxPoints: 10 },
    { kind: "test", name: "2. Test JavaScript", maxPoints: 24 },
    { kind: "homework", name: "HÜ 4 Fetch, Promises and the event loop", maxPoints: 8 },
    { kind: "plusminus", name: "Mitarbeit Dez" },
    { kind: "shorttest", name: "LZK Storage", maxPoints: 12 },
    { kind: "presentation", name: "Referat Caching" },
    { kind: "homework", name: "HÜ 5 WebSockets", maxPoints: 10 },
  ];
  let teacher;
  let year;
  let course;

  before(async () => {
    teacher = await sharedSession("teacher");
    await setPreferences(teacher, {});
    ({ year } = await examFixture(teacher));
    const { db } = openDatabase(run.databasePath);
    try {
      const klass = createClass(db, year.id, { name: "9XDENSE", students: roster.map(([username, givenName, familyName]) => ({ username, givenName, familyName })) });
      enterTeacher(db, klass.id, teacher.username.toLowerCase());
      course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights: { onlineTests: 0, manualTests: 40, shortTests: 15, presentations: 15, projects: 0, participation: 15, homework: 15 } });
      const start = new Date(`${year.startsOn}T12:00:00Z`);
      columns.forEach((input, index) => {
        const date = new Date(start.getTime() + (index + 1) * 6 * 86400000).toISOString().slice(0, 10);
        const column = createColumn(db, course.id, { ...input, date });
        roster.forEach(([username], row) => {
          const share = ((row * 7 + index * 3) % 10) / 10;
          if ((row + index) % 9 === 4) return;
          const result =
            input.kind === "plusminus" ? { mark: share > 0.6 ? "+" : share > 0.3 ? "o" : "-" }
            : input.kind === "presentation" ? { grade: 1 + Math.floor(share * 5) }
            : input.maxPoints ? { points: Math.round(share * input.maxPoints) }
            : { percent: Math.round(share * 100) };
          setResult(db, column.id, username, result);
        });
      });
    } finally {
      db.close();
    }
  });

  /** Opens the course's winter sheet at a viewport, and answers a function that restores the viewport. */
  async function openAt(viewport, semester = "ws") {
    const page = teacher.page;
    const before = page.viewport();
    await page.setViewport(viewport);
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=${semester}`, ".sl-exam-sheet");
    await whenStill(page, () => [document.querySelector(".sl-exam-sheet").getBoundingClientRect().width, document.querySelector(".sl-exam-sheet-frame").getBoundingClientRect().top]);
    return () => page.setViewport(before);
  }

  /**
   * What the sheet shows without scrolling: the rows and result columns
   * wholly inside the frame and the window, beside the cells that stay in
   * place and below the headers.
   */
  function inView() {
    return teacher.page.evaluate(() => {
      const frame = document.querySelector(".sl-exam-sheet-frame").getBoundingClientRect();
      const head = document.querySelector(".sl-exam-sheet thead").getBoundingClientRect();
      const bottom = Math.min(frame.bottom, window.innerHeight);
      const right = Math.min(frame.right, window.innerWidth);
      const rows = [...document.querySelectorAll(".sl-exam-sheet tbody tr")];
      const sticky = [...rows[0].cells].filter((cell) => getComputedStyle(cell).position === "sticky");
      const left = Math.max(frame.left, ...sticky.map((cell) => cell.getBoundingClientRect().right));
      const fits = (rect) => rect.top >= head.bottom - 1 && rect.bottom <= bottom + 1;
      return {
        rows: rows.filter((tr) => fits(tr.getBoundingClientRect())).length,
        columns: [...rows[0].querySelectorAll("td[data-column]")].filter((cell) => {
          const rect = cell.getBoundingClientRect();
          return rect.left >= left - 1 && rect.right <= right + 1;
        }).length,
        sticky: sticky.map((cell) => cell.className.split(" ")[0]),
        cells: [...rows[0].cells].slice(0, 5).map((cell) => `${cell.className.split(" ")[0] || cell.dataset.column}:${Math.round(cell.getBoundingClientRect().left)}-${Math.round(cell.getBoundingClientRect().right)}`),
        frame: [Math.round(frame.left), Math.round(right)],
      };
    });
  }

  test("at 1440×900 the sheet of 22 students and 15 columns shows at least twelve rows and ten result columns, with name and grade in place", async () => {
    const restore = await openAt({ width: 1440, height: 900 });
    try {
      assert.equal(await teacher.page.evaluate(() => document.querySelector("#sidebar").getBoundingClientRect().width), 0, "the sidebar is folded");
      const seen = await inView();
      assert.ok(seen.rows >= 12, `twelve rows or more: ${JSON.stringify(seen)}`);
      assert.ok(seen.columns >= 10, `ten result columns or more: ${JSON.stringify(seen)}`);
      assert.deepEqual(seen.sticky, ["sl-exam-name", "sl-exam-grade"], `name and grade cell stay in place: ${JSON.stringify(seen)}`);
    } finally {
      await restore();
    }
  });

  test("the sheet: the name is cut off where it is long and whole on hover, the headers stay below the bar, the title is not covered, and a field reached by the keyboard is shown whole", async () => {
    const page = teacher.page;
    const restore = await openAt({ width: 1440, height: 900 });
    try {
      const names = await page.evaluate(() =>
        Object.fromEntries(
          ["lukas.aigner", "alexander.wimmer-hohenauer"].map((username) => {
            const link = document.querySelector(`.sl-exam-sheet tbody tr[data-student="${username}"] .sl-exam-name a`);
            return [username, { cut: link.scrollWidth > link.clientWidth + 1, title: link.title, label: link.getAttribute("aria-label") }];
          })
        )
      );
      assert.deepEqual(names["lukas.aigner"], { cut: false, title: "Aigner Lukas", label: "Aigner Lukas" });
      assert.equal(names["alexander.wimmer-hohenauer"].cut, true, "the long name is cut off");
      assert.equal(names["alexander.wimmer-hohenauer"].title, "Wimmer-Hohenauer Alexander", "and whole on hover");

      // At the top the headers stand below the page's title, which they do not cover.
      const top = await page.evaluate(() => ({
        title: document.querySelector("#markdown-content h1").getBoundingClientRect().bottom,
        head: document.querySelector(".sl-exam-sheet thead").getBoundingClientRect().top,
      }));
      assert.ok(top.head >= top.title, `the title is not covered: ${JSON.stringify(top)}`);

      // 700 px down - the page as far as it goes, the rest in the sheet's frame:
      // the headers stand directly below the bar, the rows pass beneath them.
      await page.evaluate(() => {
        window.scrollTo(0, 700);
        const frame = document.querySelector(".sl-exam-sheet-frame");
        frame.scrollTop = 700 - window.scrollY;
      });
      await whenStill(page, () => document.querySelector(".sl-exam-sheet thead").getBoundingClientRect().top);
      const scrolled = await page.evaluate(() => {
        const head = document.querySelector(".sl-exam-sheet thead").getBoundingClientRect();
        const bar = document.querySelector(".sl-exam-bar").getBoundingClientRect();
        const covered = [...document.querySelectorAll(".sl-exam-sheet tbody tr")].some((tr) => {
          const rect = tr.getBoundingClientRect();
          return rect.top < head.bottom && rect.bottom > head.top;
        });
        return { bar: Math.round(bar.bottom), head: Math.round(head.top), covered };
      });
      assert.ok(scrolled.head >= scrolled.bar && scrolled.head - scrolled.bar <= 12, `the headers stand below the bar: ${JSON.stringify(scrolled)}`);
      assert.equal(scrolled.covered, true, "rows pass beneath the headers");
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        document.querySelector(".sl-exam-sheet-frame").scrollTop = 0;
      });

      // The keyboard: the last column's field, then five fields back, each shown whole.
      const whole = () =>
        page.evaluate(() => {
          const field = document.activeElement;
          const rect = field.getBoundingClientRect();
          const frame = document.querySelector(".sl-exam-sheet-frame").getBoundingClientRect();
          const sticky = Math.max(...[...field.closest("tr").cells].filter((cell) => getComputedStyle(cell).position === "sticky").map((cell) => cell.getBoundingClientRect().right));
          return { whole: rect.left >= sticky - 1 && rect.right <= frame.right + 1 && rect.top >= frame.top && rect.bottom <= Math.min(frame.bottom, window.innerHeight) + 1, field: field.dataset.assessment };
        });
      const fields = await page.$$eval('.sl-exam-sheet tbody tr[data-student="lukas.aigner"] input.sl-exam-cell', (inputs) => inputs.map((input) => input.dataset.assessment));
      await page.focus(`.sl-exam-sheet tbody tr[data-student="lukas.aigner"] input.sl-exam-cell[data-assessment="${fields.at(-2)}"]`);
      // Right at the end of a field opens its note; right again goes on to the next field, the last.
      await page.keyboard.press("End");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.assessment), fields.at(-1), "the last column's field");
      let at = await eventually(whole, (seen) => seen.whole);
      assert.equal(at.whole, true, `the last column's field is shown whole: ${JSON.stringify(at)}`);
      for (let step = 1; step <= 5; step++) {
        await page.keyboard.down("Shift");
        await page.keyboard.press("Tab");
        await page.keyboard.up("Shift");
        at = await eventually(whole, (seen) => seen.whole);
        assert.equal(at.whole, true, `Shift+Tab ${step}: the field is shown whole`);
      }
    } finally {
      await page.evaluate(() => window.scrollTo(0, 0));
      await restore();
    }
  });

  test("at 390 px only the name stays in place, as `Aigner L.`, with two result columns beside it", async () => {
    const page = teacher.page;
    const restore = await openAt({ width: 390, height: 844 });
    try {
      const name = await page.$eval('.sl-exam-sheet tbody tr[data-student="lukas.aigner"] .sl-exam-name a', (link) => ({ shown: link.innerText.trim(), title: link.title, label: link.getAttribute("aria-label") }));
      assert.deepEqual(name, { shown: "Aigner L.", title: "Aigner Lukas", label: "Aigner Lukas" });
      const seen = await inView();
      assert.deepEqual(seen.sticky, ["sl-exam-name"], `only the name stays in place: ${JSON.stringify(seen)}`);
      assert.ok(seen.columns >= 2, `two result columns beside it: ${JSON.stringify(seen)}`);
      const before = await page.$eval(".sl-exam-sheet tbody tr .sl-exam-name", (cell) => cell.getBoundingClientRect().left);
      await page.$eval(".sl-exam-sheet-frame", (frame) => frame.scrollBy(300, 0));
      await whenStill(page, () => document.querySelector(".sl-exam-sheet-frame").scrollLeft);
      const after = await page.$eval(".sl-exam-sheet tbody tr .sl-exam-name", (cell) => cell.getBoundingClientRect().left);
      assert.equal(Math.round(after), Math.round(before), "the name stays while the sheet scrolls sideways");
    } finally {
      await restore();
    }
  });

  test("above the sheet one line: no grading scale on the page, which the embed keeps; and Weights", async () => {
    const page = teacher.page;
    const restore = await openAt({ width: 1440, height: 900 });
    try {
      const onPage = await page.$eval(".sl-exam-gradebook-actions", (line) => ({
        scale: line.querySelector(".sl-exam-gradebook-scale") !== null,
        weights: line.querySelector(".sl-exam-gradebook-config")?.textContent.trim(),
        // A part that starts below the first part's bottom wrapped onto a line of its own.
        lines: (() => {
          const parts = [...line.children].filter((child) => child.offsetParent !== null).map((child) => child.getBoundingClientRect());
          return 1 + parts.filter((rect) => rect.top >= parts[0].bottom - 1).length;
        })(),
      }));
      assert.deepEqual(onPage, { scale: false, weights: "Weights", lines: 1 });
      await openPage(page, "/md/test-exam-gradebook.md", ".sl-exam-gradebook-actions");
      assert.equal(await page.$(".sl-exam-gradebook-actions .sl-exam-gradebook-scale") !== null, true, "the embed has no bar, so it keeps the grading scale");
    } finally {
      await restore();
    }
  });

  test("a student's page shows the whole year only once it holds something", async () => {
    const page = teacher.page;
    const sections = async (username) => {
      await openPage(page, `/exam/courses/${course.id}/students/${username}`, "sl-exam-gradebook-student h2");
      return page.$$eval("sl-exam-gradebook-student h2", (headings) => headings.map((heading) => heading.textContent.trim()));
    };
    assert.deepEqual(await sections("paul.moser"), ["Winter semester"], "nothing in the summer yet: the winter only");

    const { db } = openDatabase(run.databasePath);
    try {
      const summer = createColumn(db, course.id, { kind: "homework", name: "Summer lab", date: year.summerStartsOn, maxPoints: 10 });
      setResult(db, summer.id, "paul.moser", { points: 7 });
      setSemesterGrade(db, course.id, "julia.pichler", "ss", { feedback: "A good start into the year." });
    } finally {
      db.close();
    }
    assert.deepEqual(await sections("paul.moser"), ["Winter semester", "Whole year"], "a summer result shows the whole year");
    assert.deepEqual(await sections("julia.pichler"), ["Winter semester", "Whole year"], "so does feedback on the year");
    assert.equal(
      await page.$$eval('sl-exam-gradebook-student textarea[data-part="feedback"]', (areas) => areas.map((area) => area.value).includes("A good start into the year.")),
      true,
      "with that feedback"
    );
  });
});

describe("the module bar", () => {
  let student;
  let teacher;
  let year;
  let gbClass;
  let course;
  let spare;

  /** A page's markup as the server sends it, before any script ran. */
  async function html(session, reference) {
    return session.page.evaluate(async (address) => (await fetch(address, { credentials: "include" })).text(), `${applicationUrl}${reference}`);
  }

  async function open(reference) {
    await openPage(teacher.page, `${reference}`, ".sl-exam-bar");
  }

  const address = () => `${new URL(teacher.page.url()).pathname}${new URL(teacher.page.url()).search}`;

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ year, gbClass, course } = await examFixture(teacher));
    const created = await createClassFor(teacher, year.id, { name: "9XBAR", students: [] });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    spare = created.json;
  });

  test("every teacher page carries the bar as it is first shown, as a path of the chosen positions", async () => {
    for (const reference of [
      "/exam/",
      `/exam/classes/${gbClass.id}`,
      `/exam/courses/${course.id}`,
      `/exam/courses/${course.id}/gradebook`,
      `/exam/courses/${course.id}/students/${student.username.toLowerCase()}`,
      `/exam/scale?course=${course.id}`,
    ]) {
      assert.match(await html(teacher, reference), /class="sl-exam-bar"/, `${reference} carries the bar`);
    }

    await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
    assert.equal(await barPath(teacher.page), `${year.name} › 9XGB › GB › Winter semester`);
    const seen = await readBar(teacher.page);
    assert.deepEqual(
      Object.fromEntries(Object.entries(seen).map(([name, position]) => [name, [position.chosen, position.create]])),
      {
        year: [`${year.name} (current)`, "New school year"],
        // Creating a class is an admin's: a teacher's class list offers none (class-bound-teachers).
        class: ["9XGB", null],
        course: ["GB", "New course in 9XGB"],
        semester: ["Winter semester", null],
      }
    );
    assert.ok(seen.class.offered.includes("9XGB") && seen.class.offered.includes("9XBAR"), `the classes the teacher sees: ${seen.class.offered}`);

    // Nothing chosen to the left: the path ends in a crumb that names the next level.
    await open("/exam/");
    assert.equal(await barPath(teacher.page), `${year.name} › Choose a class`);
    const home = await readBar(teacher.page);
    assert.deepEqual(Object.keys(home), ["year", "class"], "no course or semester position without a class");
    assert.equal(home.class.chosen, null);
    assert.equal(home.class.create, null, "no new class for a teacher");
    await open(`/exam/classes/${spare.id}`);
    assert.equal(await barPath(teacher.page), `${year.name} › 9XBAR › Choose a course`, "a class without courses still offers its New course");
    const admin = await sharedSession("admin");
    await openPage(admin.page, `/exam/?year=${year.id}`, ".sl-exam-bar");
    assert.equal((await readBar(admin.page)).class.create, `New class in ${year.name}`, "an admin is offered a new class, named with its year");
  });

  test("the tabs lead to the gradebook, the exams and the questions, keep what is chosen and mark the page shown", async () => {
    for (const reference of ["/exam/", `/exam/classes/${gbClass.id}`, `/exam/courses/${course.id}`, `/exam/courses/${course.id}/gradebook`, `/exam/scale?course=${course.id}`, "/exam/pool", "/exam/tests"]) {
      const served = await html(teacher, reference);
      assert.match(served, /class="sl-exam-bar-page" data-page="pool"/, `${reference} carries the questions' tab`);
      assert.match(served, /class="sl-exam-bar-page" data-page="tests"/, `${reference} carries the exams' tab`);
      // The grading scale, the seating plan and the photos left the bar's tabs (planning-names-and-tabs).
      assert.doesNotMatch(served, /data-page="(scale|photos)"|sl-exam-bar-seating/, `${reference} has no tab of the scale, the photos or the seating plan`);
    }
    // The gradebook is a course's (mcp-write-tools D5): its tab is there once the bar has a course.
    for (const reference of [`/exam/courses/${course.id}`, `/exam/courses/${course.id}/gradebook`, `/exam/scale?course=${course.id}`]) {
      assert.match(await html(teacher, reference), /data-page="gradebook"/, `${reference} carries the gradebook's tab`);
    }
    for (const reference of ["/exam/", `/exam/classes/${gbClass.id}`]) {
      assert.doesNotMatch(await html(teacher, reference), /data-page="gradebook"/, `${reference} has no course, so no gradebook's tab`);
    }

    await open("/exam/");
    assert.deepEqual(await barTabs(teacher.page), {
      tests: { href: `/exam/tests?year=${year.id}`, current: null },
      pool: { href: `/exam/pool?year=${year.id}`, current: null },
      planning: { href: null, current: null },
      misc: { href: null, current: null },
    });
    assert.deepEqual(
      await teacher.page.evaluate(() => [...document.querySelectorAll(".sl-exam-bar-pages .sl-exam-bar-page")].map((tab) => tab.textContent.trim())),
      ["Exams", "Questions", "Planning", "Misc"]
    );

    await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
    assert.deepEqual(await barTabs(teacher.page), {
      gradebook: { href: `/exam/courses/${course.id}/gradebook?semester=ws`, current: "page" },
      tests: { href: `/exam/tests?course=${course.id}`, current: null },
      pool: { href: `/exam/pool?course=${course.id}`, current: null },
      planning: { href: null, current: null },
      misc: { href: null, current: null },
    });
    const chosen = async () => {
      const seen = await readBar(teacher.page);
      return [seen.year.chosen, seen.class.chosen, seen.course.chosen];
    };
    const expected = [`${year.name} (current)`, "9XGB", "GB"];

    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, '.sl-exam-bar-page[data-page="pool"]')]);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/pool");
    assert.deepEqual(await chosen(), expected, "the pool's bar keeps year, class and course");
    assert.equal((await barTabs(teacher.page)).pool.current, "page", "the pool's tab is marked");

    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, '.sl-exam-bar-page[data-page="tests"]')]);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/tests");
    assert.deepEqual(await chosen(), expected, "the tests' bar keeps year, class and course");
    assert.deepEqual(Object.entries(await barTabs(teacher.page)).filter(([, tab]) => tab.current).map(([name]) => name), ["tests"], "only the tests' tab is marked");
    await teacher.page.waitForSelector(`.sl-exam-tests-course[data-course="${course.id}"]`, { timeout: 20000 });

    // The gradebook's tab leads back to the sheet, for the semester running today.
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, '.sl-exam-bar-page[data-page="gradebook"]')]);
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/courses/${course.id}/gradebook`);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal((await barTabs(teacher.page)).gradebook.current, "page", "the gradebook's tab is marked");

    // With the class but no course chosen, the tests of that class's courses are listed, one group each.
    await open(`/exam/classes/${gbClass.id}`);
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, '.sl-exam-bar-page[data-page="tests"]')]);
    assert.equal(address(), `/exam/tests?class=${gbClass.id}`);
    // A course with tests is headed by its name; one without takes one line with its name (test-page-and-live-view D11).
    const courseNames = ".sl-exam-tests-course > h2, .sl-exam-tests-course .sl-exam-tests-course-name";
    await teacher.page.waitForSelector(courseNames, { visible: true, timeout: 20000 });
    const groups = await teacher.page.evaluate((selector) => [...document.querySelectorAll(selector)].map((name) => name.textContent), courseNames);
    assert.ok(groups.includes("9XGB GB"), `the class's courses are listed: ${groups.join(", ")}`);
    assert.ok(groups.every((group) => group.startsWith("9XGB ")), `and only the class's: ${groups.join(", ")}`);
  });

  // planning-names-and-tabs D1, D2: the Planning and Misc lists, decided on the server.
  test("the Planning and Misc lists offer what applies, keep what is chosen and mark the page shown", async () => {
    const entries = async () => Object.fromEntries(Object.entries(await readMenus(teacher.page)).map(([name, menu]) => [name, menu.entries.map((entry) => `${entry.name} ${entry.href ?? `seating:${entry.seating}`}`)]));
    // Only a year chosen: Curriculum alone, the year's calendar; no seating plan without a class, no photos for a teacher.
    await open("/exam/");
    assert.deepEqual(await entries(), {
      planning: [`curriculum /exam/curricula?year=${year.id}`],
      misc: [`calendar /exam/calendar?year=${year.id}`],
    });
    // A class chosen: its seating plan as a popup.
    await open(`/exam/classes/${gbClass.id}`);
    assert.deepEqual((await entries()).misc, [`seating seating:${gbClass.id}`, `calendar /exam/calendar?year=${year.id}&class=${gbClass.id}`]);
    // A course without a curriculum, on an instance without periods: the list of curricula alone.
    await open(`/exam/courses/${course.id}`);
    assert.deepEqual(await entries(), {
      planning: [`curriculum /exam/curricula?course=${course.id}`],
      misc: [`seating seating:${gbClass.id}`, `calendar /exam/calendar?year=${year.id}&course=${course.id}`],
    });
    assert.deepEqual(
      await teacher.page.evaluate(() => [...document.querySelectorAll(".sl-exam-bar-menu [role='option']")].map((entry) => entry.textContent.trim())),
      ["Curriculum", "Seating plan", "Calendar"]
    );

    // Choosing keeps the bar's choice, marks the list and its entry, and names the page on a phone's line.
    await chooseInMenu(teacher.page, "planning", "curriculum");
    assert.equal(address(), `/exam/curricula?course=${course.id}`);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.deepEqual([(await readBar(teacher.page)).course.chosen, await barPath(teacher.page)], ["GB", `${year.name} › 9XGB › GB › Choose a semester`]);
    const planning = (await readMenus(teacher.page)).planning;
    assert.deepEqual([planning.current, planning.entries.map((entry) => entry.selected)], [true, [true]]);
    assert.equal(await teacher.page.$eval(".sl-exam-bar-summary-page", (line) => line.textContent), "Curriculum");
    assert.deepEqual(Object.entries(await barTabs(teacher.page)).filter(([, tab]) => tab.current).map(([name]) => name), ["planning"], "only Planning is marked");

    await chooseInMenu(teacher.page, "misc", "calendar");
    assert.equal(address(), `/exam/calendar?year=${year.id}&course=${course.id}`);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal((await readBar(teacher.page)).course.chosen, "GB", "the calendar's bar keeps the course");
    assert.equal((await readMenus(teacher.page)).misc.current, true);
    assert.equal(await teacher.page.$eval("#markdown-content h1", (heading) => heading.textContent.trim()), "Calendar");

    // By keyboard: Enter opens Misc, the arrow keys walk it, Esc closes it without choosing, Enter on Seating plan opens the popup.
    await teacher.page.focus('.sl-exam-bar-menu[data-position="misc"] .sl-exam-bar-crumb');
    await teacher.page.keyboard.press("Enter");
    await teacher.page.waitForSelector("#sl-exam-bar-list-misc:not([hidden])", { visible: true });
    await teacher.page.keyboard.press("Escape");
    assert.equal(await teacher.page.$eval("#sl-exam-bar-list-misc", (list) => list.hidden), true, "Esc closes the list");
    assert.equal(address(), `/exam/calendar?year=${year.id}&course=${course.id}`, "and chooses nothing");
    await teacher.page.keyboard.press("Enter");
    await teacher.page.keyboard.press("Home");
    assert.equal(await teacher.page.$eval('.sl-exam-bar-menu[data-position="misc"] .sl-exam-bar-crumb', (crumb) => crumb.getAttribute("aria-activedescendant")), "sl-exam-bar-misc-seating");
    await teacher.page.keyboard.press("Enter");
    await teacher.page.waitForSelector(".sl-exam-seating-popup", { visible: true, timeout: 10000 });
    await teacher.page.keyboard.press("Escape");
    await teacher.page.waitForSelector(".sl-exam-seating-popup", { hidden: true, timeout: 10000 });
  });

  test("a course's page leads to its grading scale and its seating plan", async () => {
    await openPage(teacher.page, `/exam/courses/${course.id}`, "sl-exam-course .sl-exam-course-scale");
    assert.equal(await teacher.page.$eval("sl-exam-course .sl-exam-course-scale", (link) => [link.textContent.trim(), link.getAttribute("href")].join(" ")), `Grading scale /exam/scale?course=${course.id}`);
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, "sl-exam-course .sl-exam-course-scale")]);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal((await readBar(teacher.page)).course.chosen, "GB", "the scale's bar keeps the course");
    await openPage(teacher.page, `/exam/courses/${course.id}`, "sl-exam-course .sl-exam-seating-button");
    await click(teacher.page, "sl-exam-course .sl-exam-seating-button");
    await teacher.page.waitForSelector(".sl-exam-seating-popup", { visible: true, timeout: 10000 });
    await teacher.page.keyboard.press("Escape");
    await teacher.page.waitForSelector(".sl-exam-seating-popup", { hidden: true, timeout: 10000 });
  });

  test("choosing a class opens its page, and the class chosen already opens its overview", async () => {
    await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
    await chooseInBar(teacher.page, "class", "9XBAR");
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/classes/${spare.id}`);
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal(await barPath(teacher.page), `${year.name} › 9XBAR › Choose a course`);
    assert.deepEqual((await readBar(teacher.page)).course.offered, [], "the course list offers the courses of 9XBAR - none yet");

    // On a tab's page the class chosen already is the way back to its overview.
    await open(`/exam/pool?course=${course.id}`);
    await chooseInBar(teacher.page, "class", "9XGB");
    assert.equal(address(), `/exam/classes/${gbClass.id}`, "the class's page with its courses and roster");
  });

  test("the lists work with the keyboard: Enter opens with the chosen entry active, arrows move, Escape closes", async () => {
    await open(`/exam/courses/${course.id}`);
    const crumb = '.sl-exam-bar .sl-exam-bar-crumb[data-position="class"]';
    await teacher.page.focus(crumb);
    await teacher.page.keyboard.press("Enter");
    const state = () =>
      teacher.page.evaluate((selector) => {
        const button = document.querySelector(selector);
        const list = document.getElementById(button.getAttribute("aria-controls"));
        return {
          expanded: button.getAttribute("aria-expanded"),
          open: !list.hidden,
          active: document.getElementById(button.getAttribute("aria-activedescendant"))?.textContent.trim() ?? null,
          focused: document.activeElement === button,
        };
      }, crumb);
    assert.deepEqual(await state(), { expanded: "true", open: true, active: "9XGB", focused: true }, "open, the chosen class active, the focus on the crumb");
    await teacher.page.keyboard.press("Escape");
    assert.deepEqual(await state(), { expanded: "false", open: false, active: null, focused: true }, "closed, the focus back on the crumb");

    // To 9XBAR with the arrows, then Enter.
    await teacher.page.keyboard.press("ArrowDown");
    const offered = (await readBar(teacher.page)).class.offered;
    const steps = offered.indexOf("9XBAR") - offered.indexOf("9XGB");
    for (let step = 0; step < Math.abs(steps); step += 1) await teacher.page.keyboard.press(steps > 0 ? "ArrowDown" : "ArrowUp");
    assert.equal((await state()).active, "9XBAR");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), teacher.page.keyboard.press("Enter")]);
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/classes/${spare.id}`, "Enter chooses the active entry");
  });

  test("a new course is created from the course list and chosen afterwards", async () => {
    await open(`/exam/classes/${spare.id}`);
    await createInBar(teacher.page, "course");
    await teacher.page.waitForSelector("dialog[open] input[name=subject]", { timeout: 20000 });
    await teacher.page.type("dialog[open] input[name=subject]", "NVS");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, "dialog[open] button[type=submit]")]);
    const created = (await fetchAs(teacher, `/exam/api/classes/${spare.id}`)).json.courses.find((c) => c.subject === "NVS");
    assert.ok(created, "the course exists");
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/courses/${created.id}`, "its config sheet is open");
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal((await readBar(teacher.page)).course.chosen, "NVS");

    await createInBar(teacher.page, "course");
    await teacher.page.waitForSelector("dialog[open] input[name=subject]", { timeout: 20000 });
    await teacher.page.type("dialog[open] input[name=subject]", "nvs");
    await click(teacher.page, "dialog[open] button[type=submit]");
    await teacher.page.waitForFunction(() => document.querySelector("dialog[open] .sl-exam-message")?.textContent, { timeout: 10000 });
    assert.match(await teacher.page.evaluate(() => document.querySelector("dialog[open] .sl-exam-message").textContent), /already/, "a duplicate is refused as before");
  });

  test("choosing another class keeps the course of the same subject, the semester and the page", async () => {
    const kept = await fetchAs(teacher, `/exam/api/classes/${spare.id}/courses`, { method: "POST", body: { subject: "gb" } });
    assert.equal(kept.status, 200, JSON.stringify(kept.json));

    await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
    await chooseInBar(teacher.page, "class", "9XBAR");
    assert.equal(address(), `/exam/courses/${kept.json.id}/gradebook?semester=ws`, "the other class's GB, winter semester");
    await teacher.page.waitForSelector(".sl-exam-bar");
    const seen = await readBar(teacher.page);
    assert.deepEqual([seen.class.chosen, seen.course.chosen, seen.semester.chosen], ["9XBAR", "gb", "Winter semester"]);

    await open(`/exam/pool?course=${kept.json.id}`);
    await chooseInBar(teacher.page, "class", "9XGB");
    assert.equal(address(), `/exam/pool?course=${course.id}`, "the pool stays open, for GB");

    const created = await createClassFor(teacher, year.id, { name: "9XBAR2", students: [] });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    await open(`/exam/courses/${kept.json.id}`);
    await chooseInBar(teacher.page, "class", "9XBAR2");
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/classes/${created.json.id}`, "a class without the subject opens as before");
    assert.equal(await barPath(teacher.page), `${year.name} › 9XBAR2 › Choose a course`);
  });

  test("the bar is one line at 1440 px, and on a phone one line that scrolls away and opens the rest", async () => {
    const viewport = teacher.page.viewport();
    try {
      await teacher.page.setViewport({ width: 1440, height: 900 });
      await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
      const wide = await teacher.page.evaluate(() => {
        const bar = document.querySelector(".sl-exam-bar");
        const crumbs = [...bar.querySelectorAll(".sl-exam-bar-crumb, .sl-exam-bar-page")].map((element) => Math.round(element.getBoundingClientRect().top));
        return { lines: new Set(crumbs).size, position: getComputedStyle(bar).position };
      });
      assert.deepEqual(wide, { lines: 1, position: "sticky" }, "one line, staying in view");

      await teacher.page.setViewport({ width: 390, height: 844 });
      await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
      const phone = () =>
        teacher.page.evaluate(() => {
          const bar = document.querySelector(".sl-exam-bar");
          const summary = bar.querySelector(".sl-exam-bar-summary");
          return {
            height: Math.round(bar.getBoundingClientRect().height),
            summary: summary.offsetHeight,
            text: summary.textContent.trim(),
            path: bar.querySelector(".sl-exam-bar-path").offsetParent !== null,
            bottom: Math.round(bar.getBoundingClientRect().bottom),
          };
        });
      const folded = await phone();
      assert.ok(folded.height <= folded.summary + 2, `one line high: ${JSON.stringify(folded)}`);
      assert.equal(folded.path, false, "the path is folded behind the line");
      assert.match(folded.text, /9XGB · GB · Winter/, "the line names class, course and semester");
      // A short sheet gets room to scroll.
      await teacher.page.evaluate(() => {
        document.querySelector("#markdown-content").append(Object.assign(document.createElement("div"), { style: "height: 2000px" }));
        window.scrollTo(0, 300);
      });
      await teacher.page.waitForFunction(() => document.querySelector(".sl-exam-bar").getBoundingClientRect().bottom <= 50, { timeout: 5000 });

      await teacher.page.evaluate(() => window.scrollTo(0, 0));
      await click(teacher.page, ".sl-exam-bar-summary");
      assert.equal((await phone()).path, true, "the line opens the full bar");
      await chooseInBar(teacher.page, "semester", "Whole year");
      assert.equal(address(), `/exam/courses/${course.id}/gradebook?semester=ss`);
      assert.equal((await phone()).path, false, "the new page's bar is closed again");
    } finally {
      await teacher.page.setViewport(viewport);
    }
  });

  test("a page's heading names the page, its title names the record first, and the sidebar is folded", async () => {
    await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
    await teacher.page.waitForSelector(".sl-exam-sheet", { visible: true, timeout: 20000 });
    assert.deepEqual(
      await teacher.page.evaluate(() => ({ heading: document.querySelector("#markdown-content h1").textContent.trim(), title: document.title })),
      { heading: "Gradebook", title: "9XGB GB – Gradebook" }
    );
    await open("/exam/pool");
    assert.deepEqual(await teacher.page.evaluate(() => [document.querySelector("#markdown-content h1").textContent.trim(), document.title]), ["Questions", "Questions"]);

    const viewport = teacher.page.viewport();
    try {
      await teacher.page.setViewport({ width: 1600, height: 900 });
      await open(`/exam/courses/${course.id}/gradebook?semester=ws`);
      const sidebar = () => teacher.page.evaluate(() => document.querySelector("#sidebar").getBoundingClientRect().width);
      assert.equal(await sidebar(), 0, "folded on a module page");
      await click(teacher.page, "#topbar .topbar-burger");
      await teacher.page.waitForFunction(() => document.querySelector("#sidebar").getBoundingClientRect().width > 100, { timeout: 5000 });
      await render(teacher, plainPage);
      assert.ok((await sidebar()) > 100, "shown again on the next corpus page");
    } finally {
      await teacher.page.setViewport(viewport);
    }
  });

  test("no bar for a student, a teacher in student view, or anyone's own results", async () => {
    assert.doesNotMatch(await html(student, "/exam/my"), /sl-exam-bar/);
    assert.doesNotMatch(await html(teacher, "/exam/my"), /sl-exam-bar/, "a teacher's own results carry none either");
    assert.doesNotMatch(await html(student, `/exam/courses/${course.id}/gradebook`), /sl-exam-bar/);
    for (const reference of ["/exam/pool", "/exam/tests", `/exam/tests?course=${course.id}`]) {
      assert.doesNotMatch(await html(student, reference), /sl-exam-bar/, `${reference} for a student`);
    }
    assert.equal((await fetchAs(student, "/exam/api/tests")).status, 403, "the tests' list refuses a student");
    await setPreferences(teacher, { vt: 0 });
    try {
      for (const reference of ["/exam/", `/exam/courses/${course.id}/gradebook`, "/exam/pool", `/exam/tests?course=${course.id}`]) {
        assert.doesNotMatch(await html(teacher, reference), /sl-exam-bar/, `${reference} in student view`);
      }
    } finally {
      await setPreferences(teacher, {});
    }
  });
});

describe("the module's start page", () => {
  let teacher;
  let admin;
  let course;
  let questions;

  before(async () => {
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    await setPreferences(teacher, {});
    ({ course, questions } = await examFixture(teacher));
  });

  test("a running sitting reaches its live view in one click, and one scheduled this week its test", async () => {
    const running = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Home: running", questionIds: questions.map((q) => q.id) } })).json;
    const later = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Home: tomorrow", questionIds: questions.map((q) => q.id) } })).json;
    try {
      const open = await fetchAs(teacher, `/exam/api/tests/${running.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      });
      assert.equal(open.status, 200, JSON.stringify(open.json));
      const tomorrow = await fetchAs(teacher, `/exam/api/tests/${later.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), durationMinutes: 15 },
      });
      assert.equal(tomorrow.status, 200, JSON.stringify(tomorrow.json));

      await openPage(teacher.page, "/exam/", `.sl-exam-home-running[data-sitting="${open.json.id}"]`);
      const seen = await teacher.page.evaluate((ids) => {
        const entries = [...document.querySelectorAll(".sl-exam-home-due-list > li")];
        const index = (id) => entries.findIndex((entry) => entry.dataset.sitting === String(id));
        const row = entries[index(ids.open)];
        return {
          order: index(ids.open) < index(ids.tomorrow),
          text: row.textContent,
          testLink: document.querySelector(`.sl-exam-home-upcoming[data-sitting="${ids.tomorrow}"] a`).getAttribute("href"),
        };
      }, { open: open.json.id, tomorrow: tomorrow.json.id });
      assert.equal(seen.order, true, "the running sitting comes before the scheduled one");
      assert.match(seen.text, /Home: running/);
      assert.match(seen.text, /9XGB · GB/);
      assert.match(seen.text, /0 writing · 0 submitted · 0 flagged/);
      assert.equal(seen.testLink, `/exam/tests/${later.id}`);
      await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, `.sl-exam-home-running[data-sitting="${open.json.id}"] a.sl-exam-home-test`)]);
      assert.equal(new URL(teacher.page.url()).pathname, `/exam/sittings/${open.json.id}/live`, "one click to the live view");
    } finally {
      for (const test of [running, later]) await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
    }
  });

  test("the start page, a class's page, a student's page in a course and the class screen fit a phone's width", async () => {
    const student = await sharedSession("student");
    const { gbClass } = await examFixture(teacher);
    const made = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Home: a long name for the class screen on a phone", questionIds: questions.map((q) => q.id) } })).json;
    const viewport = teacher.page.viewport();
    try {
      const sitting = await fetchAs(teacher, `/exam/api/tests/${made.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      });
      assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
      await teacher.page.setViewport({ width: 390, height: 844 });
      for (const [reference, ready] of [
        ["/exam/", ".sl-exam-home-courses"],
        [`/exam/classes/${gbClass.id}`, ".sl-exam-roster"],
        [`/exam/courses/${course.id}/students/${student.username.toLowerCase()}`, "sl-exam-gradebook-student .sl-exam-save-status"],
        [`/exam/sittings/${sitting.json.id}/screen`, ".sl-exam-screen"],
      ]) {
        await openPage(teacher.page, reference, ready);
        const width = await teacher.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
        assert.ok(width[0] <= width[1], `${reference} is ${width[0]} px wide at ${width[1]} px`);
      }
    } finally {
      await teacher.page.setViewport(viewport);
      await fetchAs(teacher, `/exam/api/tests/${made.id}`, { method: "DELETE" });
    }
  });

  test("the school year's administration is folded on the current year, and its state is remembered", async () => {
    const page = admin.page;
    const details = "sl-exam-classes-home details.sl-exam-home-admin";
    await openPage(page, "/exam/", `${details} > summary`);
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.endsWith(":exam-home-admin")).forEach((key) => localStorage.removeItem(key)));
    await openPage(page, "/exam/", `${details} > summary`);
    const state = () => page.$eval(details, (element) => ({ open: element.open, table: element.querySelector(".sl-exam-classes")?.checkVisibility() === true }));
    assert.deepEqual(await state(), { open: false, table: false }, "folded below the course cards");
    assert.ok(
      await page.$eval(details, (element) => Boolean(document.querySelector(".sl-exam-home-courses").compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)),
      "below the course cards"
    );
    await click(page, `${details} > summary`);
    assert.deepEqual(await state(), { open: true, table: true }, "opening it shows the table of classes");
    await openPage(page, "/exam/", `${details} > summary`);
    assert.equal((await state()).open, true, "remembered after a reload");
    await click(page, `${details} > summary`);
    await openPage(page, "/exam/", `${details} > summary`);
    assert.equal((await state()).open, false, "and folded again");
  });
});

describe("the question pool", () => {
  let student;
  let teacher;
  let questionId;
  let imageId;


  /** An image request from inside the page: what it answered, without the bytes. */
  async function imageAs(session, reference) {
    return session.page.evaluate(async (address) => {
      const response = await fetch(address, { credentials: "include" });
      return {
        status: response.status,
        type: response.headers.get("content-type"),
        cache: response.headers.get("cache-control"),
        bytes: (await response.arrayBuffer()).byteLength,
      };
    }, `${applicationUrl}${reference}`);
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    // The pool's import, beside the instance as on babylon5: the question with the image and its image.
    const shared = await examFixture(teacher);
    questionId = shared.questions[0].id;
    imageId = shared.imageId;
  });

  test("a teacher browses the categories and finds a question by its text", async () => {
    const tree = await fetchAs(teacher, "/exam/api/pool/categories");
    assert.equal(tree.status, 200);
    assert.deepEqual(
      tree.json.map((node) => [node.nameDe, node.nameEn, node.total, node.children.map((child) => [child.nameDe, child.nameEn])]),
      [["HTTP", "HTTP", 2, [["Grundlagen", "Basics"]]]]
    );
    const found = await fetchAs(teacher, "/exam/api/pool/questions?q=EN%20PICTURE");
    assert.deepEqual(found.json.map((q) => q.id), [questionId], "found by its English text, ignoring case");
    assert.equal((await fetchAs(teacher, "/exam/api/pool/questions?q=nothing-like-this")).json.length, 0);
  });

  test("the preview has both languages, the correct answers and the image from the module", async () => {
    const shown = (await fetchAs(teacher, `/exam/api/pool/questions/${questionId}`)).json;
    assert.match(shown.textDe, /de picture \(1 richtige Antwort\)/);
    assert.match(shown.textEn, /en picture/);
    assert.doesNotMatch(shown.textDe, /style=|base64|@@PLUGINFILE@@/);
    assert.ok(shown.textDe.includes(`src="/exam/api/images/${imageId}"`));
    assert.deepEqual(shown.answers.map((a) => [a.textDe, a.correct]), [["<p>yes de</p>", true], ["<p>no de</p>", false]]);
    assert.deepEqual(shown.usage, []);

    const image = await imageAs(teacher, `/exam/api/images/${imageId}`);
    assert.deepEqual(image, { status: 200, type: "image/png", cache: "private, no-store", bytes: Buffer.from(pixel, "base64").length });
    assert.equal((await imageAs(teacher, "/exam/api/images/999999")).status, 404);
  });

  test("the browser page draws the tree, the list and a preview with the answers marked", async () => {
    await openPage(teacher.page, `/exam/pool`, ".sl-exam-pool-questions tbody tr");
    await click(teacher.page, `.sl-exam-pool-questions tr[data-question="${questionId}"] button`);
    await teacher.page.waitForSelector(".sl-exam-pool-question", { timeout: 10000 });
    await teacher.page.waitForFunction(() => [...document.querySelectorAll(".sl-exam-pool-text img")].every((img) => img.complete), {
      timeout: 10000,
    });
    const seen = await teacher.page.evaluate(() => ({
      heading: document.querySelector("#markdown-content h1")?.textContent,
      bar: Boolean(document.querySelector(".sl-exam-bar")),
      categories: [...document.querySelectorAll(".sl-exam-pool-category")].map((b) => b.textContent),
      rows: document.querySelectorAll(".sl-exam-pool-questions tbody tr").length,
      correct: [...document.querySelectorAll(".sl-exam-pool-answers li.is-correct")].map((li) => li.textContent.trim()),
      imageLoaded: [...document.querySelectorAll(".sl-exam-pool-text img")].every((img) => img.complete && img.naturalWidth === 1),
    }));
    assert.deepEqual(seen, {
      heading: "Questions",
      bar: true,
      categories: ["All categories", "HTTP (2)", "Grundlagen (2)"],
      rows: 2,
      correct: ["✓yes de"],
      imageLoaded: true,
    });
    await click(teacher.page, ".sl-exam-pool-languages button:last-child");
    assert.match(await teacher.page.$eval(".sl-exam-pool-text", (el) => el.textContent), /en picture/);
  });

  test("a long category tree keeps the buttons above it reachable at the bottom of the page", async () => {
    const viewport = teacher.page.viewport();
    await teacher.page.setViewport({ width: 1280, height: 600 });
    try {
      await openPage(teacher.page, `/exam/pool`, ".sl-exam-pool-questions tbody tr");
      const reachable = await teacher.page.evaluate(async () => {
        const list = document.querySelector(".sl-exam-pool-tree ul");
        for (let i = 0; i < 80; i++) {
          list.append(Object.assign(document.createElement("li"), { textContent: `Filler ${i}` }));
        }
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return [".sl-exam-pool-import-link"].map((selector) => {
          const link = document.querySelector(selector);
          // A link wrapped over two lines has a gap in its bounding box; hit its first line.
          const line = link.getClientRects()[0];
          const hit = document.elementFromPoint(line.left + line.width / 2, line.top + line.height / 2);
          return link.getBoundingClientRect().bottom <= window.innerHeight && hit === link;
        });
      });
      assert.deepEqual(reachable, [true], "Import questions stays visible and clickable");
    } finally {
      await teacher.page.setViewport(viewport);
    }
  });

  test("the home page leads a teacher to the pool through the bar, with no line of links at its end", async () => {
    await openPage(teacher.page, `/exam/`, '.sl-exam-bar-page[data-page="pool"]');
    await teacher.page.waitForSelector("sl-exam-classes-home .sl-exam", { timeout: 20000 });
    assert.equal(
      await teacher.page.evaluate(() => document.querySelectorAll('sl-exam-classes-home a[href^="/exam/pool"], sl-exam-classes-home a[href^="/exam/scale"]').length),
      0,
      "the start page carries no links to the pool or the scale"
    );
  });

  test("no student, and no teacher in student view, reaches the pool, its preview or its images", async () => {
    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const reference of ["/exam/api/pool/categories", "/exam/api/pool/questions", `/exam/api/pool/questions/${questionId}`]) {
        assert.equal((await fetchAs(session, reference)).status, 403, `${reference} is refused`);
      }
      assert.equal((await imageAs(session, `/exam/api/images/${imageId}`)).status, 403, "an image outside a test is refused");
      assert.deepEqual(
        await imageAs(session, "/exam/api/images/999999"),
        await imageAs(session, `/exam/api/images/${imageId}`),
        "and refused the same way as one that does not exist"
      );
      assert.deepEqual(await fetchAs(session, "/exam/pool"), nothing, "the page is not there");
    };
    await probe(student);
    await setPreferences(teacher, { vt: 0 });
    try {
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }
  });
});

describe("online tests: assembly", () => {
  let student;
  let teacher;
  let course;
  let questions;

  /** The 9XGB course of the gradebook's checks, and the pool the pool's checks imported. */
  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course, questions } = await examFixture(teacher));
    assert.equal(questions.length, 2, "the pool's checks imported two questions");
  });

  test("without a course in the bar the browser offers no way to create a test", async () => {
    await openPage(teacher.page, `/exam/pool`, ".sl-exam-pool-questions tbody tr");
    await click(teacher.page, ".sl-exam-pool-questions tbody tr:first-child");
    await teacher.page.waitForSelector(".sl-exam-pool-question", { timeout: 10000 });
    const seen = await teacher.page.evaluate(() => ({
      chosen: document.querySelectorAll(".sl-exam-pool-questions tr.is-chosen, .sl-exam-pool-questions tr[aria-selected]").length,
      assembly: Boolean(document.querySelector(".sl-exam-pool-assembly")),
    }));
    assert.deepEqual(seen, { chosen: 0, assembly: false }, "a click shows the preview and chooses nothing");
  });

  test("with a course in the bar, ticked questions become a test with their usage shown in the browser", async () => {
    await openPage(teacher.page, `/exam/pool?course=${course.id}`, ".sl-exam-pool-questions tbody tr");
    assert.match(await teacher.page.$eval(".sl-exam-pool-assembly h2", (el) => el.textContent), /9XGB GB/);
    assert.equal(await teacher.page.$$eval(".sl-exam-pool-questions tbody input[type=checkbox]", (inputs) => inputs.length), questions.length, "one box per row");
    const chosen = () => teacher.page.$$eval(".sl-exam-pool-questions tr.is-chosen", (rows) => rows.map((row) => Number(row.dataset.question)));
    // A click anywhere on a row chooses it, a second one unchooses it; the
    // first column is the row's box.
    await click(teacher.page, `tr[data-question="${questions[0].id}"] td:nth-child(3)`);
    assert.deepEqual(await chosen(), [questions[0].id]);
    await click(teacher.page, `tr[data-question="${questions[0].id}"] td:nth-child(4)`);
    assert.deepEqual(await chosen(), [], "unchosen again");
    await teacher.page.waitForSelector(".sl-exam-pool-question", { timeout: 10000 });
    for (const question of questions) await click(teacher.page, `tr[data-question="${question.id}"] td:nth-child(2)`);
    assert.deepEqual((await chosen()).sort(), questions.map((q) => q.id).sort());
    assert.match(await teacher.page.$eval(".sl-exam-pool-count", (el) => el.textContent), /2 questions chosen/);
    await teacher.page.type(".sl-exam-pool-create input[name=name]", "HTTP basics");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-pool-create button[type=submit]")]);
    const testId = Number(new URL(teacher.page.url()).pathname.split("/").pop());
    assert.ok(testId > 0, `the test's page opened: ${teacher.page.url()}`);
    await teacher.page.waitForSelector(".sl-exam-test-questions li", { visible: true, timeout: 20000 });
    const page = await teacher.page.evaluate(() => ({
      // The heading's own text, without the test's state mark beside the name.
      heading: (() => {
        const heading = document.querySelector("#markdown-content h1")?.cloneNode(true);
        heading?.querySelectorAll(".sl-exam-state, .sl-exam-help").forEach((mark) => mark.remove());
        return heading?.textContent.trim();
      })(),
      current: document.querySelector(".sl-exam-bar-page[aria-current]")?.dataset.page,
      course: document.querySelector('.sl-exam-bar .sl-exam-bar-position[data-position="course"] [aria-selected="true"]').textContent.trim(),
      questions: document.querySelectorAll(".sl-exam-test-questions > li").length,
      correct: document.querySelectorAll(".sl-exam-test-questions .is-correct").length,
    }));
    assert.deepEqual(page, { heading: "HTTP basics", current: "tests", course: "GB", questions: 2, correct: 2 });

    const shown = (await fetchAs(teacher, `/exam/api/pool/questions/${questions[0].id}`)).json;
    assert.deepEqual(shown.usage.map((u) => [u.testId, u.subject, u.className]), [[testId, "GB", "9xgb"]]);
    await openPage(teacher.page, `/exam/pool?course=${course.id}`, `tr[data-question="${questions[0].id}"]`);
    assert.equal(await teacher.page.$eval(`tr[data-question="${questions[0].id}"] td:nth-child(3)`, (td) => td.textContent), "1×", "the browser shows the usage");

    const listed = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests;
    assert.deepEqual(listed.map((t) => [t.id, t.name, t.questions]), [[testId, "HTTP basics", 2]]);
    await fetchAs(teacher, `/exam/api/tests/${testId}`, { method: "DELETE" });
  });

  test("no student, and no teacher in student view, reaches a test", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Probe", questionIds: [questions[0].id] } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const id = created.json.id;
    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const [method, reference, body] of [
        ["GET", "/exam/api/tests"],
        ["GET", `/exam/api/tests?course=${course.id}`],
        ["GET", `/exam/api/tests/${id}`],
        ["PUT", `/exam/api/tests/${id}`, { name: "Stolen" }],
        ["DELETE", `/exam/api/tests/${id}`],
        ["POST", `/exam/api/courses/${course.id}/tests`, { name: "Mine", questionIds: [questions[0].id] }],
      ]) {
        assert.equal((await fetchAs(session, reference, { method, body })).status, 403, `${method} ${reference} is refused`);
      }
      for (const reference of ["/exam/tests", `/exam/tests/${id}`]) {
        assert.deepEqual(await fetchAs(session, reference), nothing, `${reference} is not there`);
      }
    };
    try {
      await probe(student);
      await setPreferences(teacher, { vt: 0 });
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }
    const after = (await fetchAs(teacher, `/exam/api/tests/${id}`)).json;
    assert.equal(after.name, "Probe", "nothing was changed");
    await fetchAs(teacher, `/exam/api/tests/${id}`, { method: "DELETE" });
  });

  test("a test somebody has started cannot be deleted, and its questions cannot change", async () => {
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Started", questionIds: [questions[0].id] } })).json;
    // An attempt as the writing will start one, written beside the instance.
    const { db } = openDatabase(run.databasePath);
    try {
      const at = new Date().toISOString();
      const sitting = db
        .prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 600, ?)")
        .run(created.id, at, new Date(Date.now() + 3600000).toISOString(), at);
      db.prepare("INSERT OR IGNORE INTO student (username) VALUES ('probe-student')").run();
      db.prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, question_count) VALUES (?, ?, 'probe-student', ?, ?, 1)").run(
        created.id,
        Number(sitting.lastInsertRowid),
        at,
        at
      );
    } finally {
      db.close();
    }
    const refused = await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    assert.equal(refused.status, 409);
    assert.match(refused.json.error, /written/);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "PUT", body: { questionIds: [questions[1].id] } })).status, 409);
    const kept = (await fetchAs(teacher, `/exam/api/tests/${created.id}`)).json;
    assert.deepEqual([kept.started, kept.questions.map((q) => q.questionId)], [true, [questions[0].id]]);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "PUT", body: { name: "Renamed" } })).json.name, "Renamed", "renaming stays possible");
  });

  test("a scheduled sitting is deleted only by a second click on its Delete, and a click elsewhere disarms it", async () => {
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Sitting to delete", questionIds: [questions[0].id] } })).json;
    const sitting = await fetchAs(teacher, `/exam/api/tests/${created.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    const page = teacher.page;
    const button = `${sittingRow(sitting.json.id)} .sl-exam-sitting-delete`;
    const label = () => page.$eval(button, (b) => b.textContent);
    const sittings = async () => (await fetchAs(teacher, `/exam/api/tests/${created.id}`)).json.sittings.length;
    try {
      await openPage(page, `/exam/tests/${created.id}`, button);
      assert.equal(await label(), "Delete");
      await click(page, button);
      assert.equal(await label(), "Click again to delete this sitting", "the first click only arms it");
      assert.equal(await sittings(), 1, "and deletes nothing");

      // After the span of a double click: a press sooner belongs to the click that armed it.
      await new Promise((resolve) => setTimeout(resolve, confirmPauseMs));
      await click(page, "#markdown-content h1");
      assert.equal(await label(), "Delete", "a click elsewhere disarms it");
      await click(page, button);
      await page.keyboard.press("Escape");
      assert.equal(await label(), "Delete", "so does Escape");

      await confirmByClick(page, button);
      await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, button);
      assert.equal(await sittings(), 0, "the second click deletes");
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    }
  });
});

describe("online tests: writing", () => {
  let student;
  let teacher;
  let course;
  let questions;
  let imageId;

  /** A connection to the run's database beside the instance, for what only the server knows. */
  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  /** A test of both pool questions with a sitting open from a minute ago for 50 minutes. */
  async function openTest(name) {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.map((q) => q.id) } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const sitting = await fetchAs(teacher, `/exam/api/tests/${created.json.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    return { ...created.json, sitting: sitting.json };
  }

  /** The answer texts the teacher's page marks correct, per question name. */
  async function correctTexts(testId) {
    const test = (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json;
    return test.questions.map((q) => q.answers.filter((a) => a.correct).map((a) => a.textDe.replace(/<[^>]+>/g, "").trim()));
  }

  /** Clicks the answer whose text is `text` on the writing page, and waits for its save. */
  async function choose(page, text) {
    const clicked = await page.evaluate((wanted) => {
      const label = [...document.querySelectorAll(".sl-exam-attempt-answers label")].find((l) => l.textContent.trim() === wanted);
      if (!label) return false;
      label.querySelector("input").click();
      return label.closest("fieldset").dataset.n;
    }, text);
    assert.ok(clicked, `the answer "${text}" is on the page`);
    await page.waitForFunction((n) => document.querySelector(`fieldset[data-n="${n}"] .sl-exam-attempt-state`).dataset.state === "saved", { timeout: 10000 }, clicked);
  }

  /** An image request from inside the page: its status only. */
  const imageStatus = (session) =>
    session.page.evaluate(async (address) => (await fetch(address, { credentials: "include" })).status, `${applicationUrl}/exam/api/images/${imageId}`);

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course, questions, imageId } = await examFixture(teacher));
  });

  test("a student writes a test: shuffled tokens only, saved at once, resumed on reload, focus counted, submitted with points and grade only", async () => {
    const test = await openTest("Writing");
    const correct = await correctTexts(test.id);
    const page = student.page;
    const bodies = [];
    // The student's own results, drawn anew under the result once it is
    // submitted, name records by id and are not part of the writing session.
    const collect = (response) => {
      const { pathname } = new URL(response.url());
      if (pathname.startsWith("/exam/api/") && pathname !== "/exam/api/my/results" && (response.headers()["content-type"] ?? "").includes("json")) {
        bodies.push(response.text().catch(() => ""));
      }
    };
    page.on("response", collect);
    try {
      await openPage(page, `/exam/my`, "#markdown-content");
      assert.equal(await page.$(".sl-exam-bar"), null, "no bar on the student's page");
      assert.ok(await page.$("#slExamsButton.sl-exam-open"), "the Exams button is violet while a test is open");
      await page.waitForSelector(`.sl-exam-attempt-open[data-test="${test.id}"] button`, { timeout: 20000 });
      assert.deepEqual(
        await page.$eval(`.sl-exam-attempt-open[data-test="${test.id}"]`, (section) => ({
          buttons: [...section.querySelectorAll("button, a, input")].map((control) => control.textContent.trim()),
          notice: section.querySelector(".sl-exam-attempt-fullscreen-notice")?.textContent,
        })),
        {
          buttons: ["Start the test in full screen"],
          notice: "Please stay in full screen and do not switch tabs until you have finished and submitted, or it may look suspicious. Thank you.",
        },
        "the only way in is the full-screen button, with the request above it"
      );
      await click(page, `.sl-exam-attempt-open[data-test="${test.id}"] button`);
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 20000 });
      assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true, "the page is in full screen");
      assert.equal(await page.$(".sl-exam-attempt-gate"), null, "no gate after the start itself");
      await page.waitForFunction(() => [...document.querySelectorAll(".sl-exam-writing img")].every((img) => img.complete && img.naturalWidth === 1), { timeout: 10000 });
      assert.equal(await imageStatus(student), 200, "the image of an open attempt is served");

      await choose(page, correct[0][0]);
      const before = await page.$eval(".sl-exam-countdown", (el) => el.textContent);
      assert.match(before, /^1[45]:\d\d$/, `the countdown runs from the server's 15 minutes: ${before}`);

      // Leaving the page and coming back, twice.
      for (let i = 0; i < 2; i += 1) {
        await page.evaluate(() => window.dispatchEvent(new Event("blur")));
        await new Promise((resolve) => setTimeout(resolve, 300));
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await new Promise((resolve) => setTimeout(resolve, 300));
      }

      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(".sl-exam-attempt-continue", { visible: true, timeout: 20000 });
      assert.deepEqual(
        await page.evaluate(() => ({
          label: document.querySelector(".sl-exam-attempt-continue").textContent,
          questionsShown: [...document.querySelectorAll(".sl-exam-attempt-question")].some((field) => field.offsetParent !== null),
          countdown: /^1[45]:\d\d$/.test(document.querySelector(".sl-exam-countdown").textContent),
        })),
        { label: "Continue in full screen", questionsShown: false, countdown: true },
        "a reload shows the gate with the countdown running, not the questions"
      );
      await click(page, ".sl-exam-attempt-continue");
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true, "back in full screen");
      const resumed = await page.evaluate(() => [...document.querySelectorAll(".sl-exam-attempt-answers input:checked")].map((input) => input.closest("label").textContent.trim()));
      assert.deepEqual(resumed, [correct[0][0]], "the reload resumes with the saved answer");
      assert.match(await page.$eval(".sl-exam-countdown", (el) => el.textContent), /^1[45]:\d\d$/, "and the time left");

      await choose(page, correct[1][0]);
      await click(page, ".sl-exam-attempt-submit");
      assert.match(await page.$eval(".sl-exam-attempt-submit", (el) => el.textContent), /Really submit/, "submitting asks once more, in the student's language");
      await click(page, ".sl-exam-attempt-submit");
      await page.waitForSelector(".sl-exam-attempt-result", { timeout: 10000 });
      const result = await page.$eval(".sl-exam-attempt-result", (el) => el.textContent);
      assert.match(result, /2 of 2 questions correct – grade 1/);
      assert.equal(await page.$(".sl-exam-attempt-result input, .sl-exam-attempt-result .is-correct"), null, "nothing about the answers");
    } finally {
      page.off("response", collect);
    }

    const forbidden = new Set(["correct", "position", "questionId", "id", "testQuestionId", "testAnswerId"]);
    const keys = (value, found = new Set()) => {
      if (Array.isArray(value)) value.forEach((item) => keys(item, found));
      else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) found.add(key) && keys(inner, found);
      return found;
    };
    const texts = await Promise.all(bodies);
    assert.ok(texts.length >= 5, `the writing session's answers were seen: ${texts.length}`);
    for (const text of texts) {
      const leaked = [...keys(JSON.parse(text || "null"))].filter((key) => forbidden.has(key));
      assert.deepEqual(leaked, [], `a response of the writing session carries ${leaked.join(", ")}: ${text.slice(0, 200)}`);
    }

    const attempt = database((db) => db.prepare("SELECT * FROM attempt WHERE test_id = ?").get(test.id));
    assert.deepEqual([attempt.score, attempt.question_count], [2, 2], "the grade is the answers', whatever the focus log says");
    assert.ok(attempt.focus_count >= 2, `the focus losses are counted: ${attempt.focus_count}`);

    // After submission: nothing more to read.
    assert.equal(await imageStatus(student), 403, "the image is refused after submission");
    const again = await fetchAs(student, `/exam/api/attempts/${attempt.id}`);
    assert.deepEqual(Object.keys(again.json).sort(), ["grade", "questionCount", "score", "submitted"]);
    assert.equal((await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).status, 409, "no second attempt");
    assert.deepEqual((await fetchAs(student, "/exam/api/my/tests")).json.tests.filter((t) => t.testId === test.id), [], "the test is hidden");
    const stillOpen = (await fetchAs(student, "/exam/api/my/tests")).json.tests.length > 0;
    await openPage(student.page, `${plainPage}`, "#markdown-content");
    assert.equal(!!(await student.page.$("#slExamsButton.sl-exam-open")), stillOpen, "and the button is violet only while another test is still open");
  });

  test("an extension that keeps the page 'visible' is found by name; a clean page is not flagged", async () => {
    /** Opens test `id` on `page`'s writing page and waits for the server to have a heartbeat of it. */
    const writeUntilBeat = async (page, id) => {
      await openPage(page, `/exam/my`, `.sl-exam-attempt-open[data-test="${id}"] button`);
      await click(page, `.sl-exam-attempt-open[data-test="${id}"] button`);
      await page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
      const until = Date.now() + 20000;
      let row;
      do {
        await new Promise((resolve) => setTimeout(resolve, 500));
        row = database((db) => db.prepare("SELECT * FROM attempt WHERE test_id = ?").get(id));
      } while (!row?.beat_at && Date.now() < until);
      assert.ok(row?.beat_at, "a heartbeat arrived");
      return row;
    };

    const clean = await openTest("Clean browser");
    try {
      const cleanRow = await writeUntilBeat(student.page, clean.id);
      assert.deepEqual([cleanRow.tamper_detail, cleanRow.tamper_at], [null, null], "a clean page produces no finding");
      assert.equal(await student.page.$eval("iframe.sl-exam-attempt-reference", (el) => el.hidden), true, "the reference frame is hidden");
    } finally {
      // Submitted whatever happened above: an attempt left open would hide the next tests' results.
      database((db) => db.prepare("UPDATE attempt SET submitted_at = ? WHERE test_id = ? AND submitted_at IS NULL").run(new Date().toISOString(), clean.id));
    }

    // Named so the page's own text does not match what the student must not be told.
    const patched = await openTest("Kept in focus");
    const page = await student.context.newPage();
    try {
      // What extensions of the "always active window" kind do, before the page's own code.
      await page.evaluateOnNewDocument(() => {
        Object.defineProperty(Document.prototype, "visibilityState", { get: () => "visible", configurable: true });
        Object.defineProperty(Document.prototype, "hidden", { get: () => false, configurable: true });
        Object.defineProperty(document, "hasFocus", { value: () => true, configurable: true });
        for (const type of ["blur", "visibilitychange"]) {
          window.addEventListener(type, (event) => event.stopImmediatePropagation(), true);
          document.addEventListener(type, (event) => event.stopImmediatePropagation(), true);
        }
      });
      const row = await writeUntilBeat(page, patched.id);
      assert.deepEqual(row.tamper_detail?.split(",").sort(), ["hasFocus", "hidden", "visibilityState"], `the replaced properties are named: ${row.tamper_detail}`);
      assert.ok(row.tamper_at, "with the time of the finding");
      assert.equal(row.focus_count, 0, "the focus log saw nothing");
      const own = await page.evaluate(() => document.body.innerText);
      assert.doesNotMatch(own, /manipulat|visibilityState|hasFocus|heartbeat/i, "the student is not told");
    } finally {
      database((db) => db.prepare("UPDATE attempt SET submitted_at = ? WHERE test_id = ? AND submitted_at IS NULL").run(new Date().toISOString(), patched.id));
      await page.close();
    }
  });

  /** Polls the attempt of test `id` until `done(row)` holds, for up to `ms`; answers the last row read. */
  const attemptWhen = async (id, done, ms = 20000) => {
    const until = Date.now() + ms;
    let row;
    do {
      await new Promise((resolve) => setTimeout(resolve, 250));
      row = database((db) => db.prepare("SELECT * FROM attempt WHERE test_id = ?").get(id));
    } while (!(row && done(row)) && Date.now() < until);
    return row;
  };

  /** Starts test `id` on `page` with the full-screen button and waits for the questions. */
  const startOn = async (page, id) => {
    await openPage(page, `/exam/my`, `.sl-exam-attempt-open[data-test="${id}"] button`);
    await click(page, `.sl-exam-attempt-open[data-test="${id}"] button`);
    await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 20000 });
  };

  const submitAll = (id) =>
    database((db) => db.prepare("UPDATE attempt SET submitted_at = ? WHERE test_id = ? AND submitted_at IS NULL").run(new Date().toISOString(), id));

  test("leaving full screen shows the way back above the questions, which stay usable, and the stretch counts as out", async () => {
    const test = await openTest("Leaving full screen");
    const correct = await correctTexts(test.id);
    const page = student.page;
    const bar = () => page.$eval(".sl-exam-attempt-fullscreen-bar", (el) => el.offsetParent !== null);
    try {
      await startOn(page, test.id);
      assert.equal(await page.evaluate(() => document.fullscreenElement !== null), true);
      assert.equal(await bar(), false, "no bar in full screen");
      assert.ok((await attemptWhen(test.id, (row) => row.beat_at !== null)).beat_at, "a heartbeat arrived");
      // What Esc does: the browser ends full screen (a headless browser has no Esc of its own).
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => document.querySelector(".sl-exam-attempt-fullscreen-bar").offsetParent !== null, { timeout: 5000 });
      assert.equal(await page.$eval(".sl-exam-attempt-back", (el) => el.textContent), "Back to full screen");
      const layout = await page.evaluate(() => {
        const barBox = document.querySelector(".sl-exam-attempt-fullscreen-bar").getBoundingClientRect();
        const first = document.querySelector(".sl-exam-attempt-question").getBoundingClientRect();
        return { above: barBox.bottom <= first.top, position: getComputedStyle(document.querySelector(".sl-exam-attempt-fullscreen-bar")).position };
      });
      assert.deepEqual(layout, { above: true, position: "static" }, "the bar stands above the questions, not over them");
      await choose(page, correct[0][0]);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await click(page, ".sl-exam-attempt-back");
      await page.waitForFunction(() => document.fullscreenElement !== null, { timeout: 5000 });
      assert.equal(await bar(), false, "the bar goes once full screen is back");
      const row = await attemptWhen(test.id, (candidate) => candidate.out_count > 0, 15000);
      assert.equal(row.out_count, 1, "one stretch out of full screen");
      assert.ok(row.out_ms >= 1500, `timed: ${row.out_ms} ms`);
      assert.deepEqual([row.focus_count, row.fullscreen_unavailable], [0, 0], "the focus figures are unchanged");
    } finally {
      submitAll(test.id);
    }
  });

  test("a browser that refuses full screen still starts the attempt, which is flagged", async () => {
    const test = await openTest("No full screen here");
    const page = await student.context.newPage();
    try {
      await page.evaluateOnNewDocument(() => {
        Element.prototype.requestFullscreen = () => Promise.reject(new TypeError("Permissions check failed"));
      });
      await startOn(page, test.id);
      assert.equal(await page.evaluate(() => document.fullscreenElement), null, "not in full screen");
      const row = database((db) => db.prepare("SELECT * FROM attempt WHERE test_id = ?").get(test.id));
      assert.equal(row.fullscreen_unavailable, 1, "flagged as full screen not available");
      assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /not available|Tickrate/i, "the student is not told");
    } finally {
      submitAll(test.id);
      await page.close();
    }
  });

  test("a page whose animation frames are throttled reads as tick rate down", async () => {
    const test = await openTest("Throttled frames");
    const page = await student.context.newPage();
    try {
      // About 8 frames a second whatever the display: above the 5 of hidden by timing, far below any baseline.
      await page.evaluateOnNewDocument(() => {
        window.requestAnimationFrame = (callback) => setTimeout(() => callback(performance.now()), 125);
        window.cancelAnimationFrame = (handle) => clearTimeout(handle);
      });
      await startOn(page, test.id);
      await attemptWhen(test.id, (row) => row.beat_at !== null);
      // The baseline a 60 Hz display would have formed over the first spans.
      database((db) => db.prepare("UPDATE attempt SET frame_baseline = 60, rate_samples = NULL WHERE test_id = ?").run(test.id));
      const row = await attemptWhen(test.id, (candidate) => candidate.slow_count > 0, 15000);
      assert.equal(row.slow_count, 1, `tick rate down: ${row.slow_count}×, ${row.slow_ms} ms, share ${row.tick_share}‰`);
      assert.ok(row.tick_share < 500, `the share is below the threshold: ${row.tick_share}‰`);
      assert.deepEqual([row.hidden_count, row.out_count, row.focus_count], [0, 0, 0], "and nothing else is counted for it");
      const live = (await fetchAs(teacher, `/exam/api/sittings/${test.sitting.id}/live`)).json;
      const shown = live.participants.find((p) => p.username === student.username.toLowerCase());
      assert.deepEqual([shown.slowCount > 0, shown.tickShare < 0.5], [true, true], "the live view carries it");
    } finally {
      submitAll(test.id);
      await page.close();
    }
  });

  /** Whether the Exams page's results section is shown, and what it holds. */
  const resultsSection = (page) =>
    page.evaluate(() => {
      const section = document.querySelector(".sl-exam-my-results");
      return section ? { hidden: section.hidden, shown: section.offsetParent !== null, text: section.textContent } : null;
    });

  test("the Exams page hides the student's results while they write, also after a reload, and shows them again with the new result", async () => {
    const test = await openTest("Hidden results");
    const correct = await correctTexts(test.id);
    const page = student.page;
    await openPage(page, `/exam/my`, ".sl-exam-my-results sl-exam-results .sl-exam-results");
    // The page is served hidden until its owner shows it, and nothing has a box until then.
    const shownSection = async () => {
      const section = await resultsSection(page);
      return [section?.hidden, section?.shown];
    };
    assert.deepEqual(await eventually(shownSection, [false, true]), [false, true], "the results are shown while no test is written");
    // The open tests are an embed of their own and may draw after the results.
    await page.waitForSelector(`.sl-exam-attempt-open[data-test="${test.id}"] button`, { timeout: 20000 });
    await click(page, `.sl-exam-attempt-open[data-test="${test.id}"] button`);
    await page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
    assert.deepEqual(await eventually(shownSection, [true, false]), [true, false], "hidden once the test is started");

    await page.reload({ waitUntil: "domcontentloaded" });
    assert.equal((await resultsSection(page)).hidden, true, "a reload during the attempt renders them hidden from the start");
    await page.waitForSelector(".sl-exam-attempt-continue", { visible: true, timeout: 20000 });
    await click(page, ".sl-exam-attempt-continue");
    await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 20000 });
    assert.equal((await resultsSection(page)).hidden, true, "and they stay hidden once the attempt is resumed");

    await choose(page, correct[0][0]);
    await confirmByClick(page, ".sl-exam-attempt-submit");
    await page.waitForSelector(".sl-exam-attempt-result", { timeout: 10000 });
    await page.waitForFunction(
      (name) => {
        const section = document.querySelector(".sl-exam-my-results");
        return !section.hidden && section.offsetParent !== null && section.textContent.includes(name);
      },
      { timeout: 10000 },
      test.name
    );
  });

  test("the Exams page shows the results again when the server submits at the deadline with the page open", async () => {
    const test = await openTest("Hidden until the deadline");
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    database((db) => db.prepare("UPDATE attempt SET deadline = ? WHERE id = ?").run(new Date(Date.now() + 4000).toISOString(), writing.attempt));
    const page = student.page;
    await openPage(page, `/exam/my`, "#markdown-content");
    assert.equal((await resultsSection(page)).hidden, true, "hidden while the attempt runs");
    await page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
    await page.waitForSelector(".sl-exam-attempt-result", { timeout: 20000 });
    await page.waitForFunction(
      (name) => {
        const section = document.querySelector(".sl-exam-my-results");
        return !section.hidden && section.offsetParent !== null && section.textContent.includes(name);
      },
      { timeout: 10000 },
      test.name
    );
    assert.ok(database((db) => db.prepare("SELECT submitted_at FROM attempt WHERE id = ?").get(writing.attempt).submitted_at), "the server submitted it");
  });

  /**
   * The page's chrome (exam-fullscreen-chrome, exam-preview-chrome): whether
   * <html> carries `sl-writing` and `sl-previewing`, which of the sidebar, the
   * burger, the top bar's buttons and the settings menu are displayed, and
   * whether the title is.
   */
  const chromeOf = (page) =>
    page.evaluate(() => {
      const title = document.querySelector(".topbar-title");
      return {
        writing: document.documentElement.classList.contains("sl-writing"),
        previewing: document.documentElement.classList.contains("sl-previewing"),
        shown: ["#sidebar", ".topbar-burger", ".topbar-menu", "#topdown-menu"].filter((selector) => {
          const element = document.querySelector(selector);
          return element !== null && getComputedStyle(element).display !== "none";
        }),
        title: title !== null && getComputedStyle(title).display !== "none" && title.textContent.trim() !== "",
      };
    });
  const chromeHidden = { writing: true, previewing: false, shown: [], title: true };
  const chromePreviewHidden = { writing: false, previewing: true, shown: [], title: true };
  const chromeShown = { writing: false, previewing: false, shown: ["#sidebar", ".topbar-burger", ".topbar-menu", "#topdown-menu"], title: true };

  /**
   * A page whose hot-reload stream can be fed by hand: the client's
   * `EventSource` is kept, so a `reload` event of the server's shape can be
   * dispatched on it, and every navigation of the main frame is counted.
   */
  const hotReloadPage = async (session) => {
    const page = await session.context.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument(() => {
      const Original = window.EventSource;
      window.EventSource = class extends Original {
        constructor(...args) {
          super(...args);
          window.__slHotReload = this;
        }
      };
    });
    const navigations = { count: 0 };
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) navigations.count += 1;
    });
    const sendNav = async () => {
      await page.waitForFunction(() => window.__slHotReload instanceof EventSource, { timeout: 10000 });
      const before = navigations.count;
      await page.evaluate(() => {
        window.__slStay = true;
        window.__slHotReload.dispatchEvent(new MessageEvent("reload", { data: JSON.stringify({ type: "nav" }) }));
      });
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return navigations.count === before && (await page.evaluate(() => window.__slStay === true));
    };
    return { page, sendNav, navigations };
  };

  test("while a student writes, the page offers no way off it: no chrome from the start, out of full screen and after a reload, no hot reload; submitting leaves full screen and brings it all back", async () => {
    const test = await openTest("No way off");
    const correct = await correctTexts(test.id);
    const { page, sendNav, navigations } = await hotReloadPage(student);
    try {
      await openPage(page, `/exam/my`, `.sl-exam-attempt-open[data-test="${test.id}"] button`);
      assert.deepEqual(await chromeOf(page), chromeShown, "before the start the page has its chrome");
      assert.equal(isFramed(await frameOf(page)), false, "no frame before the start");
      await click(page, `.sl-exam-attempt-open[data-test="${test.id}"] button`);
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 20000 });
      assert.deepEqual(await chromeOf(page), chromeHidden, "once started only the title is left");
      assert.deepEqual(await frameOf(page), framed, "in full screen the violet frame runs around the screen and takes no clicks");
      // The padding has a transition of its own (markdown.css), so its end is waited for.
      await page.waitForFunction(() => getComputedStyle(document.querySelector("#markdown-content")).paddingLeft === "20px", { timeout: 5000 });

      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => document.querySelector(".sl-exam-attempt-fullscreen-bar").offsetParent !== null, { timeout: 5000 });
      assert.deepEqual(await chromeOf(page), chromeHidden, "out of full screen it stays hidden");
      assert.equal(isFramed(await frameOf(page)), false, "out of full screen the frame is gone, while the bar asks back");
      await click(page, ".sl-exam-attempt-back");
      await page.waitForFunction(() => document.fullscreenElement !== null, { timeout: 5000 });
      assert.deepEqual(await frameOf(page), framed, "Back to full screen brings the frame back");
      await page.evaluate(() => document.exitFullscreen());
      await page.waitForFunction(() => document.querySelector(".sl-exam-attempt-fullscreen-bar").offsetParent !== null, { timeout: 5000 });

      assert.equal(await sendNav(), true, "a hot reload during the attempt does not reload the page");

      const served = await page.evaluate(async () => (await fetch("/exam/my", { credentials: "include" })).text());
      assert.match(served, /<html [^>]*class="sl-writing"/, "a reload during the attempt is served with the chrome hidden");
      await page.reload({ waitUntil: "domcontentloaded" });
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("sl-writing")), true, "from the first byte");
      await page.waitForSelector(".sl-exam-attempt-continue", { visible: true, timeout: 20000 });
      assert.deepEqual(await chromeOf(page), chromeHidden, "behind Continue in full screen");
      assert.equal(isFramed(await frameOf(page)), false, "and no frame behind it");

      // At a phone's width nothing is left to open, and nothing runs off the side.
      await page.setViewport({ width: 390, height: 800 });
      assert.deepEqual(
        await page.evaluate(() => ({ fits: document.documentElement.scrollWidth <= window.innerWidth })),
        { fits: true },
        "390 px: no horizontal scroll"
      );
      assert.deepEqual(await chromeOf(page), chromeHidden, "390 px: the chrome stays hidden");
      await page.setViewport({ width: 1280, height: 800 });

      await click(page, ".sl-exam-attempt-continue");
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await page.evaluate(() => document.fullscreenElement !== null), true, "in full screen again");
      assert.deepEqual(await frameOf(page), framed, "framed again");
      // Answer and Submit are clicked through the frame below.
      await choose(page, correct[0][0]);
      // Skipped once more on the resumed page, so a reload caught up after submitting would show.
      assert.equal(await sendNav(), true, "a hot reload on the resumed attempt does not reload the page either");
      const navigated = navigations.count;
      await confirmByClick(page, ".sl-exam-attempt-submit");
      await page.waitForSelector(".sl-exam-attempt-result", { timeout: 10000 });
      await page.waitForFunction(() => document.fullscreenElement === null, { timeout: 5000 });
      assert.deepEqual(await chromeOf(page), chromeShown, "after submitting the chrome is back, without a reload");
      assert.equal(isFramed(await frameOf(page)), false, "and the result has no frame");
      assert.equal(await page.$(".sl-exam-attempt-fullscreen-bar"), null, "and no bar asks for full screen");

      await new Promise((resolve) => setTimeout(resolve, 2000));
      assert.deepEqual(
        [navigations.count, await page.evaluate(() => window.__slStay === true)],
        [navigated, true],
        "the skipped hot reloads are not caught up after submitting"
      );
      assert.match(await page.$eval(".sl-exam-attempt-result", (el) => el.textContent), /1 of 2 questions correct/, "the result stays on the page");
    } finally {
      submitAll(test.id);
      await page.close();
    }
  });

  test("at the deadline the page leaves full screen and brings the chrome back", async () => {
    const test = await openTest("Chrome until the deadline");
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    database((db) => db.prepare("UPDATE attempt SET deadline = ? WHERE id = ?").run(new Date(Date.now() + 8000).toISOString(), writing.attempt));
    const page = await student.context.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    try {
      await openPage(page, `/exam/my`, ".sl-exam-attempt-continue");
      await click(page, ".sl-exam-attempt-continue");
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await page.evaluate(() => document.fullscreenElement !== null), true, "written in full screen");
      assert.deepEqual(await chromeOf(page), chromeHidden, "without the chrome");
      await page.waitForSelector(".sl-exam-attempt-result", { timeout: 20000 });
      await page.waitForFunction(() => document.fullscreenElement === null, { timeout: 5000 });
      assert.deepEqual(await chromeOf(page), chromeShown, "the chrome is back with the result");
      assert.ok(database((db) => db.prepare("SELECT submitted_at FROM attempt WHERE id = ?").get(writing.attempt).submitted_at), "the server submitted it");
    } finally {
      submitAll(test.id);
      await page.close();
    }
  });

  test("a content page that places a test beside results keeps the results visible while the student writes", async () => {
    const test = await openTest("Beside results");
    const page = student.page;
    await render(student, "/md/test-exam-writing-beside-results.md");
    await page.waitForSelector(`.sl-exam-attempt-open[data-test="${test.id}"] button`, { timeout: 20000 });
    await page.waitForSelector("sl-exam-results .sl-exam-results", { timeout: 20000 });
    await click(page, `.sl-exam-attempt-open[data-test="${test.id}"] button`);
    await page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
    assert.ok(await page.$eval("sl-exam-results", (el) => el.offsetParent !== null && !el.closest("[hidden]")), "the results element stays visible");
    const attempt = database((db) => db.prepare("SELECT id FROM attempt WHERE test_id = ?").get(test.id).id);
    assert.equal((await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" })).status, 200);
  });

  test("a student's open tests appear and go without a reload: a sitting created, one whose window opens later, a test deleted", async () => {
    const page = student.page;
    await openPage(page, `/exam/my`, "sl-exam-test .sl-exam-attempt");
    const shown = (id) => page.$(`.sl-exam-attempt-open[data-test="${id}"]`);

    const now = await openTest("Streamed now");
    await page.waitForSelector(`.sl-exam-attempt-open[data-test="${now.id}"]`, { timeout: 5000 });
    await page.waitForSelector("#slExamsButton.sl-exam-open", { timeout: 5000 });

    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Streamed later", questionIds: questions.map((q) => q.id) } });
    const sitting = await fetchAs(teacher, `/exam/api/tests/${created.json.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() + 3000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    assert.equal(await shown(created.json.id), null, "not before its window opens");
    await page.waitForSelector(`.sl-exam-attempt-open[data-test="${created.json.id}"]`, { timeout: 10000 });

    for (const id of [now.id, created.json.id]) {
      assert.equal((await fetchAs(teacher, `/exam/api/tests/${id}`, { method: "DELETE" })).status, 200);
    }
    await page.waitForFunction(
      (ids) => ids.every((id) => !document.querySelector(`.sl-exam-attempt-open[data-test="${id}"]`)),
      { timeout: 5000 },
      [now.id, created.json.id]
    );
  });

  test("a teacher tries a test in a window of its own, without the chrome; Submit ends it out of full screen with a restart, and nothing is saved, submitted or graded", async () => {
    const test = await openTest("Preview");
    await openPage(teacher.page, `/exam/tests/${test.id}`, ".sl-exam-test-preview");
    assert.deepEqual(
      await teacher.page.$eval(".sl-exam-test-preview", (a) => [a.getAttribute("href"), a.getAttribute("target")]),
      [`/exam/tests/${test.id}/preview`, "_blank"],
      "it opens in a new window"
    );
    const served = await teacher.page.evaluate(async (id) => (await fetch(`/exam/tests/${id}/preview`, { credentials: "include" })).text(), test.id);
    assert.match(served, /<html [^>]*class="sl-previewing"/, "the preview page is served with the chrome hidden");
    const writes = [];
    const watch = (request) => {
      if (request.method() !== "GET" && new URL(request.url()).pathname.startsWith("/exam/api/")) writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
    };
    teacher.page.on("request", watch);
    try {
      await openPage(teacher.page, `/exam/tests/${test.id}/preview`, ".sl-exam-writing[data-preview='1'] .sl-exam-attempt-continue");
      assert.equal(await teacher.page.$(".sl-exam-bar"), null, "as a student sees it, without the bar");
      assert.match(await teacher.page.$eval(".sl-exam-attempt-preview", (el) => el.textContent), /Teacher preview/, "the controls follow the teacher's language, English by default");
      assert.match(await teacher.page.$eval(".sl-exam-countdown", (el) => el.textContent), /^1[45]:\d\d$/, "the sitting's duration");
      assert.equal(await teacher.page.$eval(".sl-exam-attempt-continue", (el) => el.textContent), "Start the test in full screen", "the student's button, in front of the questions");
      assert.deepEqual(await chromeOf(teacher.page), chromePreviewHidden, "behind the gate only the title is left");
      assert.equal(isFramed(await frameOf(teacher.page)), false, "and no frame behind the gate");
      await click(teacher.page, ".sl-exam-attempt-continue");
      await teacher.page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await teacher.page.evaluate(() => document.fullscreenElement !== null), true, "in full screen");
      assert.deepEqual(await chromeOf(teacher.page), chromePreviewHidden, "while trying it only the title is left");
      assert.deepEqual(await frameOf(teacher.page), framed, "the preview in full screen is framed too");
      // The answer and both clicks on Submit go through the frame.
      await click(teacher.page, ".sl-exam-attempt-answers label");
      assert.equal(await teacher.page.$$eval(".sl-exam-attempt-answers input:checked", (inputs) => inputs.length), 1, "the click on an answer reaches it");
      await click(teacher.page, ".sl-exam-attempt-submit");
      assert.equal(await teacher.page.$eval(".sl-exam-attempt-submit", (el) => el.dataset.armed), "1", "the first Submit asks again");
      assert.equal(await teacher.page.$(".sl-exam-attempt-preview-ended"), null, "and does not end the preview yet");
      await new Promise((resolve) => setTimeout(resolve, confirmPauseMs));
      await click(teacher.page, ".sl-exam-attempt-submit");
      await teacher.page.waitForSelector(".sl-exam-attempt-preview-ended", { timeout: 10000 });
      await teacher.page.waitForFunction(() => document.fullscreenElement === null, { timeout: 5000 });
      assert.deepEqual(await chromeOf(teacher.page), chromeShown, "the second ends it: the chrome is back, without a reload");
      assert.equal(isFramed(await frameOf(teacher.page)), false, "and the frame is gone");
      assert.match(await teacher.page.$eval(".sl-exam-attempt-preview-ended", (el) => el.textContent), /The preview has ended\. Nothing was submitted\./);
      assert.equal(await teacher.page.$eval(".sl-exam-attempt-restart", (el) => el.textContent), "Start the preview again");
      assert.equal(await teacher.page.$(".sl-exam-attempt-result"), null, "no result");
      assert.equal(await teacher.page.$(".sl-exam-attempt-fullscreen-bar"), null, "and no bar asks for full screen");

      // The content slides back beside the returning sidebar (markdown.css's transition); a click meanwhile misses.
      await teacher.page.waitForFunction(() => document.getAnimations().length === 0, { timeout: 5000 });
      await click(teacher.page, ".sl-exam-attempt-restart");
      await teacher.page.waitForSelector(".sl-exam-writing[data-preview='1'] .sl-exam-attempt-continue", { visible: true, timeout: 10000 });
      assert.deepEqual(await chromeOf(teacher.page), chromePreviewHidden, "started again, the chrome is hidden again");
      assert.equal(await teacher.page.$$eval(".sl-exam-attempt-answers input:checked", (inputs) => inputs.length), 0, "with no answer chosen");
    } finally {
      teacher.page.off("request", watch);
      await teacher.page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
    }
    assert.deepEqual(writes, [], "the preview wrote nothing");
    const preview = (await fetchAs(teacher, `/exam/api/tests/${test.id}/preview`)).json;
    assert.doesNotMatch(JSON.stringify(preview), /"correct"|"position"|"id"/, "the preview carries no flags either");
    assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE test_id = ?").get(test.id).n), 0, "no attempt");
    assert.equal((await fetchAs(student, `/exam/api/tests/${test.id}/preview`)).status, 403, "a student is refused");
    assert.deepEqual(await fetchAs(student, `/exam/tests/${test.id}/preview`), await fetchAs(student, absent), "and finds no page");
  });

  test("when a teacher's preview runs out of time it ends out of full screen, with the chrome back and a restart", async () => {
    const test = await openTest("Preview until the deadline");
    database((db) => db.prepare("UPDATE sitting SET duration_s = 8 WHERE test_id = ?").run(test.id));
    const page = await teacher.context.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    try {
      await openPage(page, `/exam/tests/${test.id}/preview`, ".sl-exam-attempt-continue");
      await click(page, ".sl-exam-attempt-continue");
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await page.evaluate(() => document.fullscreenElement !== null), true, "tried in full screen");
      assert.deepEqual(await chromeOf(page), chromePreviewHidden, "without the chrome");
      await page.waitForSelector(".sl-exam-attempt-preview-ended", { timeout: 20000 });
      await page.waitForFunction(() => document.fullscreenElement === null, { timeout: 5000 });
      assert.deepEqual(await chromeOf(page), chromeShown, "the chrome is back");
      assert.equal(isFramed(await frameOf(page)), false, "the frame is gone");
      assert.match(await page.$eval(".sl-exam-attempt-preview-ended", (el) => el.textContent), /Time is up/, "the note says the time is up");
      assert.ok(await page.$(".sl-exam-attempt-restart"), "with the restart button");
      assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE test_id = ?").get(test.id).n), 0, "no attempt");
    } finally {
      await page.close();
    }
  });

  test("a hot reload during a teacher's preview reloads it, again without the chrome and behind the gate", async () => {
    const test = await openTest("Preview with hot reload");
    const { page, sendNav } = await hotReloadPage(teacher);
    try {
      await openPage(page, `/exam/tests/${test.id}/preview`, ".sl-exam-attempt-continue");
      await click(page, ".sl-exam-attempt-continue");
      await page.waitForSelector(".sl-exam-attempt-question", { visible: true, timeout: 10000 });
      assert.equal(await sendNav(), false, "the preview page is reloaded");
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("sl-previewing")), true, "from the first byte without the chrome");
      await page.waitForSelector(".sl-exam-attempt-continue", { visible: true, timeout: 20000 });
      assert.deepEqual(await chromeOf(page), chromePreviewHidden, "behind the gate, only the title is left");
    } finally {
      await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
      await page.close();
    }
  });

  test("a teacher shows a test's solution on the board: correct answers, the class's share and counts, no names, no foreign host", async () => {
    const tests = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests;
    const written = tests.find((t) => t.name === "Writing");
    const unwritten = tests.find((t) => t.name === "Preview");
    await openPage(teacher.page, `/exam/tests/${written.id}`, ".sl-exam-test-solution");
    assert.deepEqual(
      await teacher.page.$eval(".sl-exam-test-solution", (a) => [a.getAttribute("href"), a.getAttribute("target")]),
      [`/exam/tests/${written.id}/solution`, "_blank"],
      "the test's page opens the solution in a new window"
    );

    const deck = async (testId) => {
      const hosts = new Set();
      const record = (request) => hosts.add(new URL(request.url()).host);
      teacher.page.on("request", record);
      try {
        await openPage(teacher.page, `/exam/tests/${testId}/solution`, ".reveal");
        await teacher.page.waitForFunction(() => document.body.style.display !== "none", { timeout: 10000 });
        const seen = await teacher.page.evaluate(() => ({
          html: document.documentElement.outerHTML,
          revealed: Boolean(document.querySelector(".reveal.ready, .reveal .slides section.present")),
          questions: [...document.querySelectorAll("section.sl-board-question")].map((s) => ({
            correct: s.querySelectorAll(".sl-board-correct").length,
            share: s.querySelector(".sl-board-share")?.textContent ?? null,
            counts: [...s.querySelectorAll(".sl-board-answers li")].map((li) => li.querySelector(".sl-board-count")?.textContent ?? null),
          })),
        }));
        return { ...seen, hosts: [...hosts] };
      } finally {
        teacher.page.off("request", record);
      }
    };

    const flags = (await fetchAs(teacher, `/exam/api/tests/${written.id}`)).json.questions.map((q) => q.answers.map((a) => a.correct));
    const thrownBefore = consoleErrors(teacher.page).length;
    const solved = await deck(written.id);
    assert.ok(solved.revealed, "the deck runs in the presentation view");
    // It used to overflow the stack while it laid itself out hidden (test-page-and-live-view D12).
    assert.deepEqual(consoleErrors(teacher.page).slice(thrownBefore).filter((error) => error.startsWith("uncaught:")), [], "the solution throws nothing");
    // The one submitted attempt answered every question correctly.
    assert.deepEqual(
      solved.questions,
      flags.map((answers) => ({
        correct: answers.filter(Boolean).length,
        share: "Richtig beantwortet: 100 % · 1 richtig · 0 falsch · 0 leer",
        counts: answers.map((correct) => (correct ? "1×" : "0×")),
      })),
      "one slide per question, its correct answers marked, the share and counts of the one submitted attempt and how often each answer was chosen"
    );
    assert.deepEqual(solved.hosts, [new URL(applicationUrl).host], `the deck contacts no other host: ${solved.hosts.join(", ")}`);
    const names = database((db) => db.prepare("SELECT username, given_name, family_name FROM student").all())
      .flatMap((s) => [s.username, s.given_name, s.family_name])
      .filter((value) => typeof value === "string" && value.length > 2);
    assert.ok(names.length > 0);
    assert.deepEqual(names.filter((name) => solved.html.toLowerCase().includes(name.toLowerCase())), [], "no student is named in the deck");

    const fresh = await deck(unwritten.id);
    assert.ok(fresh.questions.length > 0 && fresh.questions.every((q) => q.correct > 0 && q.share === null && q.counts.every((c) => c === null)), "a test nobody wrote shows the answers and no share, no counts");

    assert.deepEqual(await fetchAs(student, `/exam/tests/${written.id}/solution`), await fetchAs(student, absent), "a student finds no deck");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.deepEqual(await fetchAs(teacher, `/exam/tests/${written.id}/solution`), await fetchAs(teacher, absent), "nor does a teacher in student view");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("a submitted attempt is a read-only field of its test's column in the sheet, and counts in the proposal", async () => {
    const tests = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests;
    const written = tests.find((t) => t.name === "Writing");
    const username = student.username.toLowerCase();
    const overview = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const column = overview.columns.find((c) => c.id === `test-${written.id}`);
    assert.deepEqual([column.category, column.readOnly, column.maxPoints, column.name], ["onlineTests", true, 2, "Writing"]);
    const row = overview.students.find((r) => r.username === username);
    assert.deepEqual(row.results[column.id], { value: 1, points: 2 });
    assert.ok(row.categories.onlineTests, "the online tests count in the proposal");
    assert.equal(overview.students.find((r) => r.username === "gb-other-student").results[column.id], undefined, "nobody else has a result");

    const own = (await fetchAs(student, "/exam/api/my/results")).json.courses.find((c) => c.subject === "GB");
    assert.ok(own.entries.some((e) => e.name === "Writing" && e.points === 2 && e.maxPoints === 2), "the student's own results show the test by name");

    // The arrow keys below need two manual columns beside the online ones;
    // the gradebook's checks leave them, a run of this group alone makes them.
    const manual = overview.columns.filter((c) => !c.readOnly).length;
    const startsOn = (await fetchAs(teacher, "/exam/api/years")).json.current.startsOn;
    for (let n = manual; n < 2; n++) {
      const added = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "test", name: `Manual ${n + 1}`, date: startsOn, maxPoints: 10 } });
      assert.equal(added.status, 200, JSON.stringify(added.json));
    }

    await openPage(teacher.page, `/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-sheet");
    const cell = await teacher.page.$eval(`td.sl-exam-online-result[data-column="${column.id}"][data-student="${username}"]`, (td) => ({
      text: td.textContent,
      points: td.querySelector(".sl-exam-online-text")?.title.split(" · ")[0],
      fields: td.querySelectorAll("input, select").length,
      notes: td.querySelectorAll("textarea.sl-exam-note").length,
    }));
    assert.deepEqual(cell, { text: "1", points: "2/2", fields: 0, notes: 0 }, "shown as its grade with the points on hover, nothing to type into, and no note field until it is asked for");
    // The grade, the last leading column, is parted from the results by a thicker line.
    const parting = await teacher.page.$$eval(".sl-exam-sheet .sl-exam-leading-end", (cells) => cells.map((cell) => getComputedStyle(cell).borderRightWidth));
    assert.ok(parting.length >= 2 && parting.every((width) => width === "3px"), `the grade column's right edge: ${parting.join(",")}`);
    const head = await teacher.page.$eval(`th[data-column="${column.id}"]`, (th) => ({
      link: th.querySelector("a")?.getAttribute("href"),
      linked: [...th.children].map((child) => child.className || child.localName).join() === "a,sl-exam-icon-button sl-exam-column-evaluation" && Boolean(th.querySelector("a .sl-exam-column-day")),
      edit: Boolean(th.querySelector("button.sl-exam-column-edit")),
    }));
    assert.deepEqual(head, { link: `/exam/tests/${written.id}`, linked: true, edit: false }, "its date links to the test, its evaluation button sits beside the link, and nothing in it opens a dialog");

    // The arrow keys pass over the online columns: they are the sheet's first,
    // so left from the first manual field stays there, and right goes on.
    const fields = await teacher.page.$$eval(`input.sl-exam-cell[data-student="${username}"]`, (inputs) => inputs.map((input) => Number(input.dataset.col)));
    const online = await teacher.page.$$eval("th.sl-exam-column-online", (ths) => ths.length);
    assert.ok(online >= 1 && fields.length >= 2, `online columns ${online}, fields ${fields.join(",")}`);
    assert.equal(Math.min(...fields), online, "the first field is the first manual column");
    const first = `input.sl-exam-cell[data-student="${username}"][data-col="${online}"]`;
    await teacher.page.focus(first);
    await teacher.page.evaluate((s) => document.querySelector(s).select(), first);
    await teacher.page.keyboard.press("ArrowLeft");
    assert.equal(await teacher.page.evaluate(() => Number(document.activeElement.dataset.col)), online, "left stays in the first field");
    await teacher.page.keyboard.press("ArrowRight");
    assert.equal(await teacher.page.evaluate(() => document.activeElement.dataset.part), "note", "into the field's own note first");
    await teacher.page.keyboard.press("ArrowRight");
    assert.equal(await teacher.page.evaluate(() => Number(document.activeElement.dataset.col)), Math.min(...fields.filter((col) => col > online)));
    await teacher.page.keyboard.press("ArrowLeft");
    await teacher.page.keyboard.press("ArrowLeft");
    assert.equal(await teacher.page.evaluate(() => Number(document.activeElement.dataset.col)), online, "and back, never into an online column");

    // A click on an online test's cell opens its note field, also for a student without an attempt.
    const otherCell = `td.sl-exam-online-result[data-column="${column.id}"][data-student="gb-other-student"]`;
    await teacher.page.evaluate(() => {
      document.querySelector(".sl-exam-scroll").scrollLeft = 0;
    });
    await openCellNote(teacher.page, column.id, "gb-other-student");
    await teacher.page.keyboard.type("Ill, make-up on 12 Dec");
    await teacher.page.keyboard.press("Tab");
    const notedRow = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.students.find((r) => r.username === "gb-other-student");
    const noted = await eventually(notedRow, (row) => row.notes?.[column.id] !== undefined);
    assert.equal(await teacher.page.$eval(otherCell, (td) => td.querySelector("input") === null && td.textContent.trim() === ""), true, "the cell still shows no result and cannot be typed into");
    assert.deepEqual([noted.results[column.id], noted.notes[column.id]], [undefined, "Ill, make-up on 12 Dec"], "a note and still no result");
    assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}/notes/${column.id}/gb-other-student`, { method: "DELETE" })).status, 200);

    // The column head shows the test's name as it was written: the corpus
    // tables' capitalize must not reach the module's tables.
    const quiz = "Quiz: HTTP and databases";
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${written.id}`, { method: "PUT", body: { name: quiz } })).status, 200);
    try {
      await openPage(teacher.page, `/exam/courses/${course.id}/gradebook?semester=ws`, `th[data-column="${column.id}"] a`);
      const shown = await teacher.page.$eval(`th[data-column="${column.id}"]`, (th) => ({
        name: th.title.split("\n")[0],
        label: th.querySelector("a").getAttribute("aria-label"),
        transform: getComputedStyle(th).textTransform,
      }));
      assert.deepEqual(shown, { name: quiz, label: `Open the test ${quiz}`, transform: "none" });
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${written.id}`, { method: "PUT", body: { name: "Writing" } });
    }
  });

  test("the sheet's weight row: a homework at 90 % and an online test at 50 %, saved and marked, hover and proposal follow, the arrows stay out", async () => {
    const page = teacher.page;
    const username = student.username.toLowerCase();
    const written = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests.find((t) => t.name === "Writing");
    const online = `test-${written.id}`;
    const startsOn = (await fetchAs(teacher, "/exam/api/years")).json.current.startsOn;
    const homework = async (name, percent) => {
      const added = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "homework", name, date: startsOn } });
      assert.equal(added.status, 200, JSON.stringify(added.json));
      assert.equal(added.json.weight, 100, "a new column weighs 100 %");
      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${added.json.id}/results/${username}`, { method: "PUT", body: { percent } })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${added.json.id}/release`, { method: "PUT" })).status, 200);
      return added.json;
    };
    const full = await homework("HW full", 100);
    const empty = await homework("HW empty", 0);
    const overview = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const studentRow = async () => (await overview()).students.find((r) => r.username === username);
    const columnOf = async (id) => (await overview()).columns.find((c) => String(c.id) === String(id));
    const weightField = (id) => `input.sl-exam-weight[data-weight="${id}"]`;
    const enter = async (selector, text) => {
      await page.focus(selector);
      await page.evaluate((s) => document.querySelector(s).select(), selector);
      await page.keyboard.type(text);
      await page.keyboard.press("Tab");
      await page.waitForFunction((s) => !document.querySelector(s).classList.contains("is-saving"), { timeout: 10000 }, selector);
    };
    try {
      const before = (await studentRow()).categories.homework.fraction;
      await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, weightField(empty.id));
      const row = await page.$eval("tfoot tr.sl-exam-weight-row", (tr) => ({ label: tr.querySelector("th[data-sticky]")?.textContent, fields: tr.querySelectorAll("input.sl-exam-weight").length }));
      assert.ok(row.label && row.fields >= 3, `the weight row below the students: ${JSON.stringify(row)}`);
      assert.equal(await page.$eval(weightField(empty.id), (input) => input.value), "100");
      const proposalTitle = async () => (await readGradeCell(page, username)).proposalTitle;
      const titleBefore = await proposalTitle();

      await enter(weightField(empty.id), "90");
      const saved = await page.$eval(weightField(empty.id), (input) => ({ saved: input.classList.contains("is-saved"), changed: input.closest("td").classList.contains("sl-exam-weight-changed") }));
      assert.deepEqual(saved, { saved: true, changed: true }, "saved and standing out");
      assert.equal(await page.$eval(weightField(full.id), (input) => input.closest("td").classList.contains("sl-exam-weight-changed")), false, "a column at 100 % does not");
      assert.equal((await columnOf(empty.id)).weight, 90);
      assert.match(await page.$eval(`thead th[data-column="${empty.id}"]`, (th) => th.title), /90 %/, "the header's hover names the weight");
      const after = (await studentRow()).categories.homework.fraction;
      assert.ok(after > before, `the 0 % homework counts less: ${before} -> ${after}`);
      await eventually(proposalTitle, (title) => title !== titleBefore);

      await enter(weightField(online), "50");
      assert.equal((await columnOf(online)).weight, 50, "the online test's weight is saved through its test");
      assert.equal(await page.$eval(`thead th[data-column="${online}"] a`, (a) => a.getAttribute("href")), `/exam/tests/${written.id}`, "its header still links to the test");

      await enter(weightField(empty.id), "250");
      assert.equal(await page.$eval(weightField(empty.id), (input) => input.classList.contains("is-refused")), true, "250 is refused at the field");
      assert.equal((await columnOf(empty.id)).weight, 90, "and the column keeps its weight");

      // The down arrow from the last student's field stays in the student rows.
      const last = await page.$$eval(`tbody input.sl-exam-cell[data-assessment="${empty.id}"]`, (inputs) => inputs.at(-1).dataset.student);
      const lastField = `tbody input.sl-exam-cell[data-assessment="${empty.id}"][data-student="${last}"]`;
      await page.focus(lastField);
      await page.evaluate((s) => document.querySelector(s).select(), lastField);
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains("sl-exam-cell") && !document.activeElement.closest("tfoot")), true, "the focus is not in the weight row");

      // The student sees the weight beside their result.
      const own = (await fetchAs(student, "/exam/api/my/results")).json.courses.find((c) => c.subject === "GB");
      assert.equal(own.entries.find((e) => e.name === "HW empty").weight, 90);
      await openPage(student.page, "/exam/my", ".sl-exam-weight-note");
      const notes = await student.page.$$eval(".sl-exam-weight-note", (spans) => spans.map((span) => span.closest("tr").firstChild.textContent + ": " + span.textContent));
      assert.ok(notes.some((line) => line.startsWith("HW empty") && /90 %/.test(line)), notes.join(" | "));
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${written.id}/weight`, { method: "PUT", body: { weight: 100 } });
      for (const column of [full, empty]) await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
    }
  });

  test("a test's evaluation opens as a popup from the sheet's header and from the test's page, with the same numbers", async () => {
    const page = teacher.page;
    const tests = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests;
    const written = tests.find((t) => t.name === "Writing");
    const online = `test-${written.id}`;
    const username = student.username.toLowerCase();
    const startsOn = (await fetchAs(teacher, "/exam/api/years")).json.current.startsOn;
    const created = [];
    const add = async (body) => {
      const answer = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { date: startsOn, ...body } });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      created.push(answer.json.id);
      return answer.json;
    };
    /** The open popup's numbers: the count per grade and the summary's lines, once it has loaded. */
    const shown = async () => {
      await page.waitForSelector("dialog.sl-exam-evaluation[open][data-ready]", { timeout: 10000 });
      return page.evaluate(() => {
        const dialog = document.querySelector("dialog.sl-exam-evaluation[open]");
        return {
          dialogs: document.querySelectorAll("dialog[open]").length,
          distribution: [...dialog.querySelectorAll("tbody tr")].map((tr) => [tr.dataset.grade, tr.querySelector(".sl-exam-evaluation-count").textContent, tr.querySelector(".sl-exam-evaluation-bar").dataset.tone ?? null]),
          summary: Object.fromEntries([...dialog.querySelectorAll("dd[data-summary]")].map((dd) => [dd.dataset.summary, dd.textContent])),
        };
      });
    };
    // `close()` drops `open` at once; the dialog itself goes with the `close` event a task later.
    const closed = () => page.waitForFunction(() => !document.querySelector("dialog[open], dialog.sl-exam-evaluation"), { timeout: 5000 });
    const setDark = (dark) =>
      page.evaluate((on) => {
        for (const element of document.querySelectorAll("body, #markdown-content")) element.classList.toggle("dark-mode", on);
      }, dark);
    try {
      // A paper test of 24 with two results, a participation round, and paper tests up to nine columns.
      const paper = await add({ kind: "test", name: "Evaluation check", maxPoints: 24 });
      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${paper.id}/results/${username}`, { method: "PUT", body: { points: 22 } })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${paper.id}/results/gb-other-student`, { method: "PUT", body: { points: 11 } })).status, 200);
      const round = await add({ kind: "plusminus" });
      const columns = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.length;
      for (let n = columns; n < 9; n++) await add({ kind: "test", name: `Width ${n}`, maxPoints: 10 });

      const api = (await fetchAs(teacher, `/exam/api/courses/${course.id}/columns/${paper.id}/evaluation`)).json;
      assert.deepEqual([api.distribution, api.results], [{ 1: 1, 2: 0, 3: 0, 4: 0, 5: 1 }, 2]);

      await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, `th[data-column="${paper.id}"] .sl-exam-column-evaluation`);
      const heads = await page.evaluate((roundId) => ({
        round: Boolean(document.querySelector(`th[data-column="${roundId}"] .sl-exam-column-evaluation`)),
        label: document.querySelector("th .sl-exam-column-evaluation")?.getAttribute("aria-label"),
      }), String(round.id));
      assert.equal(heads.round, false, "a participation column has no evaluation button");
      assert.match(heads.label, /^Evaluation of /, "the button is named by its column");

      // The evaluation buttons make the header of a sheet of nine and more columns no wider.
      const widths = await page.evaluate(() => {
        const table = document.querySelector(".sl-exam-sheet");
        const before = table.getBoundingClientRect().width;
        const buttons = [...table.querySelectorAll(".sl-exam-column-evaluation")];
        const places = buttons.map((button) => [button.parentElement, button.nextSibling]);
        buttons.forEach((button) => button.remove());
        const without = table.getBoundingClientRect().width;
        places.forEach(([parent, next], index) => parent.insertBefore(buttons[index], next));
        return { before, without, columns: table.querySelectorAll("thead th[data-column]").length, buttons: buttons.length };
      });
      assert.ok(widths.columns >= 9 && widths.buttons >= 2, `columns ${widths.columns}, buttons ${widths.buttons}`);
      assert.ok(widths.before - widths.without <= 4, `the header grew by ${widths.before - widths.without}px`);

      // From the sheet: the evaluation, not the column's dialog; Escape leaves the sheet as it was.
      const before = await page.evaluate(() => {
        const scroller = document.querySelector(".sl-exam-scroll");
        scroller.scrollLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        return { scroll: scroller.scrollLeft, url: location.href };
      });
      await click(page, `th[data-column="${paper.id}"] .sl-exam-column-evaluation`);
      const fromSheet = await shown();
      // The averages in the reader's format, as the page writes them: 3.0 / 3,0 and 69% / 69 %.
      const formatted = await page.evaluate(() => {
        const locale = document.documentElement.dataset.slLocale || document.documentElement.lang;
        return {
          averageGrade: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(3),
          averageFraction: new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 }).format(33 / 48),
        };
      });
      assert.deepEqual(
        fromSheet,
        {
          dialogs: 1,
          distribution: [["1", "1", "grade-1"], ["2", "0", "grade-2"], ["3", "0", "grade-3"], ["4", "0", "grade-4"], ["5", "1", "grade-5"]],
          summary: { ...formatted, results: "2", missing: fromSheet.summary.missing },
        },
        "the paper test's grades, (22 + 11) / 48 and the average grade of a 1 and a 5"
      );
      assert.equal(Number(fromSheet.summary.missing), api.missing);
      await page.keyboard.press("Escape");
      await closed();
      const after = await page.evaluate(() => ({ scroll: document.querySelector(".sl-exam-scroll").scrollLeft, url: location.href, dialogs: document.querySelectorAll("dialog").length }));
      assert.deepEqual(after, { ...before, dialogs: 0 }, "the same semester at the same scroll position, the popup gone");

      // A click on the shaded page closes it too; the header's own button still opens the column's dialog.
      await click(page, `th[data-column="${paper.id}"] .sl-exam-column-evaluation`);
      await shown();
      await page.mouse.click(3, 3);
      await closed();
      await click(page, `th[data-column="${paper.id}"] button.sl-exam-column-edit`);
      await page.waitForSelector("dialog[open] .sl-exam-column-close", { timeout: 5000 });
      assert.equal(await page.$("dialog.sl-exam-evaluation"), null, "the header's button opens the column's dialog, not the evaluation");
      await click(page, "dialog[open] .sl-exam-column-close");
      await closed();

      // Light and dark mode: legible text, the five bars standing out in their own colours; dark mode dark.
      const looks = () => page.evaluate(() => {
        const luminance = (colour) => {
          const [r, g, b] = colour.match(/[\d.]+/g).slice(0, 3).map((v) => {
            const c = Number(v) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const contrast = (a, b) => {
          const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
          return (hi + 0.05) / (lo + 0.05);
        };
        const dialog = document.querySelector("dialog.sl-exam-evaluation[open]");
        const background = getComputedStyle(dialog).backgroundColor;
        const bar = (grade) => getComputedStyle(dialog.querySelector(`tr[data-grade="${grade}"] .sl-exam-evaluation-bar`)).backgroundColor;
        return {
          background: luminance(background),
          text: contrast(getComputedStyle(dialog.querySelector("dd")).color, background),
          bars: [1, 2, 3, 4, 5].map((grade) => contrast(bar(grade), background)),
          distinct: new Set([1, 2, 3, 4, 5].map(bar)).size,
        };
      });
      await click(page, `th[data-column="${paper.id}"] .sl-exam-column-evaluation`);
      await shown();
      const light = await looks();
      assert.ok(light.background > 0.8 && light.text >= 4.5, `the light popup is legible: ${JSON.stringify(light)}`);
      assert.ok(light.bars.every((c) => c >= 3) && light.distinct === 5, `the five bars stand out in light mode, each in its own colour: ${JSON.stringify(light)}`);
      await click(page, "dialog.sl-exam-evaluation[open] .sl-exam-evaluation-close");
      await closed();
      await setDark(true);
      await click(page, `th[data-column="${paper.id}"] .sl-exam-column-evaluation`);
      await shown();
      const dark = await looks();
      assert.ok(dark.background < 0.05, `the popup's background is dark: ${dark.background}`);
      assert.ok(dark.text >= 4.5, `its text is legible: ${dark.text}`);
      assert.ok(dark.bars.every((c) => c >= 3) && dark.distinct === 5, `the five bars stand out, each in its own colour: ${JSON.stringify(dark)}`);
      await click(page, "dialog.sl-exam-evaluation[open] .sl-exam-evaluation-close");
      await closed();
      await setDark(false);

      // The online test: from its header, then from its page, the same numbers.
      await click(page, `th[data-column="${online}"] .sl-exam-column-evaluation`);
      const onlineFromSheet = await shown();
      assert.equal(page.url(), before.url, "the page stays on the sheet");
      await page.keyboard.press("Escape");
      await closed();
      await openPage(page, `/exam/tests/${written.id}`, ".sl-exam-test-actions .sl-exam-test-evaluation");
      await click(page, ".sl-exam-test-evaluation");
      const onlineFromPage = await shown();
      assert.deepEqual(onlineFromPage, onlineFromSheet, "the test's page and the sheet show the same evaluation");
      assert.equal(onlineFromPage.summary.results, "1", "the one submitted attempt");
      await page.keyboard.press("Escape");
      await closed();

      // A test without a sitting has no column and offers no evaluation.
      const assembled = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Only assembled", questionIds: questions.map((q) => q.id) } });
      assert.equal(assembled.status, 200, JSON.stringify(assembled.json));
      try {
        assert.equal((await fetchAs(teacher, `/exam/api/tests/${assembled.json.id}`)).json.column, null);
        await openPage(page, `/exam/tests/${assembled.json.id}`, ".sl-exam-test-actions");
        assert.equal(await page.$(".sl-exam-test-evaluation"), null, "no evaluation before the first sitting");
      } finally {
        await fetchAs(teacher, `/exam/api/tests/${assembled.json.id}`, { method: "DELETE" });
      }
    } finally {
      await setDark(false).catch(() => {});
      for (const id of created) await fetchAs(teacher, `/exam/api/assessments/${id}`, { method: "DELETE" });
    }
  });

  test("a second browser is refused and recorded until the teacher unbinds the attempt, and the live view names both browsers", async () => {
    const firefox = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0";
    const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
    const android = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.58 Mobile Safari/537.36";
    const original = await student.page.browser().userAgent();
    const test = await openTest("Device");
    const username = student.username.toLowerCase();
    const row = `sl-exam-live tr[data-username="${username}"]`;
    const dialogs = [];
    const onDialog = (dialog) => {
      dialogs.push(dialog.type());
      dialog.dismiss().catch(() => {});
    };
    teacher.page.on("dialog", onDialog);
    try {
      await student.page.setUserAgent(firefox);
      const started = await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" });
      assert.equal(started.status, 200);
      const attemptId = started.json.attempt;
      const cookieName = `sl-attempt-${attemptId}`;
      const cookie = (await student.context.cookies()).find((c) => c.name === cookieName);
      assert.ok(cookie, "the browser holds the attempt's cookie");
      assert.deepEqual([cookie.httpOnly, cookie.sameSite, cookie.path], [true, "Strict", "/exam/"]);

      await openPage(teacher.page, `/exam/sittings/${test.sitting.id}/live`, "#markdown-content");
      await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
      await teacher.page.waitForSelector(`${row} .sl-exam-live-bound .sl-exam-live-ua-short`, { timeout: 20000 });
      assert.deepEqual(
        await teacher.page.$eval(`${row} .sl-exam-live-ua-short`, (el) => [el.textContent, el.title]),
        ["Firefox 131 · Windows", firefox],
        "the short label, and the full string on mouse-over"
      );
      assert.equal(await liveDetailsShown(teacher.page, username), false, "the full string is not in the row");
      const details = await liveDetails(teacher.page, username);
      assert.equal(await teacher.page.$eval(`${details} .sl-exam-live-bound .sl-exam-live-ua-full`, (el) => (el.hidden ? null : el.textContent)), firefox, "the details show the full string in place");
      await closeLiveDetails(teacher.page, username);
      assert.equal(await liveDetailsShown(teacher.page, username), false, "and closing them hides it");

      // Another browser of the same account: the session without the cookie.
      await student.context.deleteCookie(cookie);
      await student.page.setUserAgent(safari);
      const refused = await fetchAs(student, `/exam/api/attempts/${attemptId}`);
      assert.equal(refused.status, 409);
      assert.match(refused.json.error, /another browser/);
      assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM refused_device WHERE attempt_id = ?").get(attemptId).n), 1, "the refusal is recorded");
      const refusedIn = `${await liveDetails(teacher.page, username)} .sl-exam-live-refused`;
      await teacher.page.waitForFunction((selector) => document.querySelector(selector)?.textContent.includes("Safari 18 · iOS"), { timeout: 10000 }, refusedIn);
      assert.match(await teacher.page.$eval(refusedIn, (el) => el.textContent), /^1 refused/, "the count, and the browser refused last");
      await closeLiveDetails(teacher.page, username);

      assert.equal((await fetchAs(student, `/exam/api/attempts/${attemptId}/release`, { method: "POST" })).status, 403, "a student cannot unbind");
      const unbind = await liveMenuItem(teacher.page, username, "release");
      assert.equal(await teacher.page.$eval(unbind, (b) => b.textContent), "Unbind browser");
      await click(teacher.page, unbind);
      await teacher.page.waitForSelector(`${row} .sl-exam-live-bound[data-bound="waiting"]`, { timeout: 10000 });
      assert.match(await teacher.page.$eval(`${row} .sl-exam-live-bound`, (el) => el.textContent), /waiting for the next browser/);
      assert.deepEqual(dialogs, [], "a single click, no dialog");

      await student.page.setUserAgent(android);
      const resumed = await fetchAs(student, `/exam/api/attempts/${attemptId}`);
      assert.equal(resumed.status, 200, "the unbound attempt resumes on the new browser");
      assert.ok(resumed.json.remainingMs > 0 && resumed.json.questions.length === 2);
      assert.ok((await student.context.cookies()).some((c) => c.name === cookieName && c.value !== cookie.value), "bound to the new browser");
      await teacher.page.waitForFunction(
        (selector) => document.querySelector(`${selector} .sl-exam-live-bound .sl-exam-live-ua-short`)?.textContent === "Chrome 130 · Android",
        { timeout: 10000 },
        row
      );

      // Nothing of it reaches the class screen or the student.
      const agents = [firefox, safari, android];
      const carries = (text) => agents.filter((agent) => text.includes(agent) || text.includes(agent.slice(0, 60)));
      await openPage(teacher.page, `/exam/sittings/${test.sitting.id}/screen`, ".sl-exam-screen-clock");
      const screen = await teacher.page.evaluate(() => document.body.innerText + document.body.innerHTML);
      assert.deepEqual(carries(screen), [], "the class screen names no browser");
      assert.doesNotMatch(screen, /Firefox 131|Safari 18|Chrome 130/);
      assert.deepEqual(carries(JSON.stringify(resumed.json)), [], "the student's attempt names no browser");
      // The writing page is drawn behind its full-screen gate: present, not shown.
      await openPage(student.page, `/exam/my`, "#markdown-content");
      await student.page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
      const own = await student.page.evaluate(() => document.body.innerHTML);
      assert.deepEqual(carries(own), [], "nor does the student's writing page");
      assert.doesNotMatch(own, /Chrome 130 · Android|Bound to browser/);
      await fetchAs(student, `/exam/api/attempts/${attemptId}/submit`, { method: "POST" });
    } finally {
      teacher.page.off("dialog", onDialog);
      await student.page.setUserAgent(original);
    }
  });

  test("a write after the deadline is refused, and the attempt is submitted with what was saved", async () => {
    const test = await openTest("Late");
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    const first = writing.questions[0];
    assert.equal((await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${first.n}`, { method: "PUT", body: { tokens: [first.answers[0].token] } })).status, 200);
    database((db) => db.prepare("UPDATE attempt SET deadline = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), writing.attempt));
    const late = await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${first.n}`, { method: "PUT", body: { tokens: [first.answers[1].token] } });
    assert.equal(late.status, 409, "the late write is refused");
    const row = database((db) => db.prepare("SELECT * FROM attempt WHERE id = ?").get(writing.attempt));
    assert.ok(row.submitted_at, "submitted");
    const chosen = database((db) => db.prepare("SELECT COUNT(*) AS n FROM response WHERE attempt_id = ?").get(writing.attempt).n);
    assert.equal(chosen, 1, "with the answer saved before the deadline, unchanged");
  });

  test("at the deadline an attempt whose page is closed is submitted by the server", async () => {
    const test = await openTest("Closed");
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    const first = writing.questions[0];
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${first.n}`, { method: "PUT", body: { tokens: [first.answers[0].token] } });
    await openPage(student.page, `${plainPage}`, "#markdown-content");
    database((db) => db.prepare("UPDATE attempt SET deadline = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), writing.attempt));
    const until = Date.now() + 45000;
    let row;
    do {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      row = database((db) => db.prepare("SELECT * FROM attempt WHERE id = ?").get(writing.attempt));
    } while (!row.submitted_at && Date.now() < until);
    assert.ok(row.submitted_at, "the sweep submitted it within 45 s");
    assert.equal(row.submitted_at, row.deadline, "at its deadline");
    assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM response WHERE attempt_id = ?").get(writing.attempt).n), 1);
  });

  test("the review opens once the sitting is over, from the student's results and from the student's page, with the chosen and the correct marks", async () => {
    const name = "Reviewed";
    const test = await openTest(name);
    const username = student.username.toLowerCase();
    // Nothing of this describe is still being written, so the Exams page shows the results.
    database((db) => db.prepare("UPDATE attempt SET deadline = ? WHERE username = ? AND submitted_at IS NULL").run(new Date(Date.now() - 1000).toISOString(), username));
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    // Question 1 right, question 2 with one wrong answer only.
    const tokensOf = (n, correct) =>
      database((db) =>
        db
          .prepare(
            `SELECT t.token FROM attempt_question aq JOIN test_answer a ON a.test_question_id = aq.test_question_id AND a.correct = ?
             JOIN attempt_token t ON t.attempt_id = aq.attempt_id AND t.test_answer_id = a.id WHERE aq.attempt_id = ? AND aq.position = ? ORDER BY t.position`
          )
          .all(correct ? 1 : 0, writing.attempt, n - 1)
          .map((row) => row.token)
      );
    const save = (n, tokens) => fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${n}`, { method: "PUT", body: { tokens } });
    assert.equal((await save(1, tokensOf(1, true))).status, 200);
    assert.equal((await save(2, tokensOf(2, false).slice(0, 1))).status, 200);
    assert.equal((await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" })).status, 200);

    /** The student's results row of the test: its cells' text and the review link, if any. */
    const resultRow = async () => {
      await openPage(student.page, `/exam/my`, ".sl-exam-my-results sl-exam-results .sl-exam-results");
      return student.page.$$eval(
        ".sl-exam-results .sl-exam-entries tbody tr",
        (rows, wanted) => {
          const row = rows.find((tr) => tr.cells[0]?.textContent === wanted);
          const link = row?.querySelector("a.sl-exam-review-link");
          return row ? { link: link?.getAttribute("href") ?? null, label: link?.getAttribute("aria-label") ?? null, links: document.querySelectorAll(".sl-exam-results a.sl-exam-review-link").length } : null;
        },
        name
      );
    };
    const before = await resultRow();
    assert.ok(before, "the test is among the results");
    assert.equal(before.link, null, "no review link while the sitting runs");
    const review = `/exam/api/attempts/${writing.attempt}/review`;
    const early = await fetchAs(student, review);
    assert.equal(early.status, 409, "and the review is refused");
    assert.doesNotMatch(JSON.stringify(early.json), /correct/, "without a word on what is correct");

    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${test.sitting.id}/end`, { method: "POST" })).status, 200);
    const after = await resultRow();
    assert.equal(after.link, `/exam/my/attempts/${writing.attempt}`, "the link once the sitting is over");
    assert.ok(after.label.includes(name), `the link's label names the test: ${after.label}`);
    assert.equal(after.links, before.links + 1, "no other row changed");

    /** What a review page shows, per question: number, verdict, and each answer's marks. */
    const shown = (page) =>
      page.evaluate(() => ({
        summary: document.querySelector(".sl-exam-review-summary")?.textContent ?? null,
        questions: [...document.querySelectorAll(".sl-exam-review-question")].map((section) => ({
          n: section.dataset.n,
          text: section.querySelector(".sl-exam-pool-text").textContent.trim(),
          scored: section.classList.contains("sl-exam-review-scored"),
          verdict: section.querySelector(".sl-exam-review-verdict").getAttribute("aria-label"),
          answers: [...section.querySelectorAll(".sl-exam-review-answers li")].map((li) => ({
            text: li.querySelector(".sl-exam-pool-answer").textContent.trim(),
            chosen: li.classList.contains("sl-exam-review-chosen"),
            chosenLabel: li.querySelector(".sl-exam-review-choice").getAttribute("aria-label"),
            correct: li.classList.contains("sl-exam-review-correct"),
            mark: li.querySelector(".sl-exam-review-mark").textContent,
            markLabel: li.querySelector(".sl-exam-review-mark").getAttribute("aria-label"),
          })),
        })),
      }));
    await click(student.page, `a.sl-exam-review-link[href="${after.link}"]`);
    await student.page.waitForSelector(".sl-exam-review-question", { timeout: 20000 });
    assert.equal(new URL(student.page.url()).pathname, after.link);
    assert.equal(await student.page.$(".sl-exam-bar"), null, "no teacher's bar");
    assert.ok(await student.page.$('.sl-exam-review-back a[href="/exam/my"]'), "a way back to the results");
    const own = await shown(student.page);
    assert.match(own.summary, /^1\/2 · /, "points out of questions, and the grade");
    assert.deepEqual(own.questions.map((q) => [q.n, q.scored]), [["1", true], ["2", false]]);
    assert.deepEqual(own.questions.map((q) => q.text), writing.questions.map((q) => q.text.replace(/<[^>]+>/g, "").trim()), "the attempt's own order");
    for (const [index, question] of own.questions.entries()) {
      assert.deepEqual(question.answers.map((a) => a.text), writing.questions[index].answers.map((a) => a.text.replace(/<[^>]+>/g, "").trim()), `answers of ${question.n} in the attempt's order`);
      for (const answer of question.answers) {
        assert.equal(answer.mark, answer.correct ? "✓" : "✗");
        assert.ok(answer.markLabel, "the correctness mark is given as text too");
        assert.equal(Boolean(answer.chosenLabel), answer.chosen, "a chosen answer says so as text");
      }
    }
    assert.ok(own.questions[0].answers.filter((a) => a.correct).every((a) => a.chosen), "question 1: every correct answer chosen");
    assert.deepEqual(own.questions[1].answers.filter((a) => a.chosen).map((a) => a.correct), [false], "question 2: one wrong answer chosen");

    // The teacher opens the same review from the student's page.
    await openPage(teacher.page, `/exam/courses/${course.id}/students/${username}`, "#markdown-content");
    const teacherLink = `/exam/courses/${course.id}/students/${username}/attempts/${writing.attempt}`;
    await teacher.page.waitForSelector(`a.sl-exam-review-link[href="${teacherLink}"]`, { timeout: 20000 });
    await click(teacher.page, `a.sl-exam-review-link[href="${teacherLink}"]`);
    await teacher.page.waitForSelector(".sl-exam-review-question", { timeout: 20000 });
    assert.ok(await teacher.page.$(".sl-exam-bar"), "the teacher's page has the bar");
    assert.ok(await teacher.page.$(`.sl-exam-review-back a[href="/exam/courses/${course.id}/students/${username}"]`), "and a way back to the student");
    const theirs = await shown(teacher.page);
    assert.deepEqual(
      theirs.questions.map((q) => [q.n, q.text, q.scored, q.answers.map((a) => [a.text, a.chosen, a.correct])]),
      own.questions.map((q) => [q.n, q.text, q.scored, q.answers.map((a) => [a.text, a.chosen, a.correct])]),
      "the same questions, marks and order as the student's"
    );
    assert.equal((await fetchAs(student, `/exam/api/courses/${course.id}/students/${username}/attempts/${writing.attempt}`)).status, 403, "a student at the teacher's address");
  });

  test("no student reaches another student's attempt, and a teacher cannot write a test", async () => {
    const test = await openTest("Others");
    const foreign = database((db) => {
      const sitting = db.prepare("SELECT id FROM sitting WHERE test_id = ?").get(test.id).id;
      const at = new Date().toISOString();
      return Number(
        db
          .prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, question_count, device_hash) VALUES (?, ?, 'gb-other-student', ?, ?, 2, 'x')")
          .run(test.id, sitting, at, new Date(Date.now() + 600000).toISOString()).lastInsertRowid
      );
    });
    for (const [method, reference, body] of [
      ["GET", `/exam/api/attempts/${foreign}`],
      ["PUT", `/exam/api/attempts/${foreign}/questions/1`, { tokens: [] }],
      ["POST", `/exam/api/attempts/${foreign}/submit`],
      ["POST", `/exam/api/attempts/${foreign}/focus`, { state: "away" }],
    ]) {
      assert.equal((await fetchAs(student, reference, { method, body })).status, 404, `${method} ${reference}: somebody else's attempt does not exist`);
    }
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).status, 403, "a teacher is refused");
    assert.deepEqual((await fetchAs(teacher, "/exam/api/my/tests")).json.tests, [], "and has no open test");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).status, 404, "in student view, on no roster");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("the heartbeat is guarded like the focus log and refuses a body of any other shape", async () => {
    const test = await openTest("Heartbeat");
    const sitting = database((db) => db.prepare("SELECT id FROM sitting WHERE test_id = ?").get(test.id).id);
    const foreign = database((db) => {
      const at = new Date().toISOString();
      return Number(
        db
          .prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, question_count, device_hash) VALUES (?, ?, 'gb-other-student', ?, ?, 2, 'x')")
          .run(test.id, sitting, at, new Date(Date.now() + 600000).toISOString()).lastInsertRowid
      );
    });
    const clean = { frames: 300, hidden: false, reportedAway: false, tampered: [] };
    const beat = (session, id, body = clean) => fetchAs(session, `/exam/api/attempts/${id}/beat`, { method: "POST", body });
    assert.equal((await beat(student, foreign)).status, 404, "somebody else's attempt does not exist");
    assert.equal((await beat(teacher, foreign)).status, 403, "a teacher is refused");

    const own = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json.attempt;
    const first = await beat(student, own);
    assert.deepEqual([first.status, first.json], [200, { recorded: true }]);
    for (const body of [
      {},
      { ...clean, frames: -3 },
      { ...clean, hidden: "yes" },
      { ...clean, tampered: ["onblur"] },
      { ...clean, ticks: -1 },
      { ...clean, ticks: 2.5 },
      { ...clean, ticks: "20" },
      { ...clean, out: "yes" },
      { ...clean, noFullscreen: 1 },
    ]) {
      assert.equal((await beat(student, own, body)).status, 400, JSON.stringify(body));
    }
    assert.equal((await beat(student, own, { ...clean, ticks: 20, out: false, noFullscreen: false })).status, 200, "the full beat of a current page");
    const cookie = (await student.context.cookies()).find((c) => c.name === `sl-attempt-${own}`);
    await student.context.deleteCookie(cookie);
    try {
      assert.equal((await beat(student, own)).status, 409, "another browser is refused");
    } finally {
      database((db) => db.prepare("UPDATE attempt SET submitted_at = ? WHERE id = ?").run(new Date().toISOString(), own));
    }
  });

  test("a start without full screen flags the attempt; a start of any other shape is refused", async () => {
    const test = await openTest("Refused full screen");
    const start = (body) => fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST", body });
    assert.equal((await start({ fullscreen: "no" })).status, 400, "not a yes/no");
    const started = await start({ fullscreen: false });
    try {
      assert.equal(started.status, 200, "the attempt starts anyway");
      const row = database((db) => db.prepare("SELECT fullscreen_unavailable FROM attempt WHERE id = ?").get(started.json.attempt));
      assert.equal(row.fullscreen_unavailable, 1, "and is flagged as full screen not available");
      assert.doesNotMatch(JSON.stringify(started.json), /full_?screen/i, "the student is not told");
    } finally {
      database((db) => db.prepare("UPDATE attempt SET submitted_at = ? WHERE test_id = ? AND submitted_at IS NULL").run(new Date().toISOString(), test.id));
    }
  });
});

describe("online tests: the live view", () => {
  let student;
  let teacher;
  let course;
  let questions;
  let written;
  let sitting;

  /** The live view's row of the shared student, as the page shows it. */
  const studentRow = () =>
    teacher.page.evaluate((username) => {
      const row = document.querySelector(`sl-exam-live tr[data-username="${username}"]`);
      return row ? { status: row.dataset.status, focus: row.querySelector(".sl-exam-live-focus").textContent } : null;
    }, student.username.toLowerCase());

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course, questions } = await examFixture(teacher));
  });

  /** A test with a sitting open now, its live view open on the teacher's page. */
  async function openLive(name) {
    written = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.map((q) => q.id) } })).json;
    sitting = (
      await fetchAs(teacher, `/exam/api/tests/${written.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, "#markdown-content");
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
    assert.deepEqual(await studentRow(), { status: "not started", focus: "–" });
  }

  test("the stream refuses a request without a session and a student's, and sends them nothing", async () => {
    await openLive("Live refusals");
    const anonymous = await fetch(`${applicationUrl}/exam/api/sittings/${sitting.id}/events`, { redirect: "manual", signal: AbortSignal.timeout(5000) });
    assert.notEqual(anonymous.status, 200);
    assert.doesNotMatch(anonymous.headers.get("content-type") ?? "", /event-stream/);
    const asStudent = await student.page.evaluate(async (address) => {
      const response = await fetch(address, { credentials: "include" });
      return { status: response.status, type: response.headers.get("content-type") };
    }, `${applicationUrl}/exam/api/sittings/${sitting.id}/events`);
    assert.equal(asStudent.status, 403);
    assert.doesNotMatch(asStudent.type ?? "", /event-stream/);
    for (const reference of [`/exam/api/sittings/${sitting.id}/live`]) assert.equal((await fetchAs(student, reference)).status, 403);
    assert.deepEqual(await fetchAs(student, `/exam/sittings/${sitting.id}/live`), await fetchAs(student, absent), "the page is not there");
  });

  test("a start, a focus loss and a submission reach the teacher at once, and the hot-reload channel carries none of it", async () => {
    await openLive("Live changes");
    // Listening on the unauthenticated hot-reload channel, as anybody can.
    const controller = new AbortController();
    const heard = [];
    const listening = fetch(`${applicationUrl}/hot-reload`, { signal: controller.signal })
      .then(async (response) => {
        const reader = response.body.getReader();
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          heard.push(Buffer.from(value).toString("utf8"));
        }
      })
      .catch(() => {});
    try {
      const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
      await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 5000 }, student.username.toLowerCase());
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "away" } });
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "back" } });
      await teacher.page.waitForFunction((u) => /left 1×/.test(document.querySelector(`sl-exam-live tr[data-username="${u}"] .sl-exam-live-focus`)?.title), { timeout: 5000 }, student.username.toLowerCase());
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
      await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "submitted", { timeout: 5000 }, student.username.toLowerCase());
      assert.equal(await teacher.page.evaluate(() => document.querySelector("sl-exam-live").dataset.mode), "stream", "pushed, not polled");
    } finally {
      controller.abort();
      await listening;
    }
    const channel = heard.join("");
    for (const trace of [student.username.toLowerCase(), "Live changes", "submitted", "writing", "attempt", "sitting"]) {
      assert.ok(!channel.includes(trace), `the hot-reload channel carried "${trace}": ${channel.slice(0, 200)}`);
    }
  });

  test("when the stream fails the view keeps updating from snapshots", async () => {
    await openLive("Live fallback");
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").fallBack());
    assert.equal(await teacher.page.evaluate(() => document.querySelector("sl-exam-live").dataset.mode), "polling");
    await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 12000 }, student.username.toLowerCase());
    assert.equal(await teacher.page.evaluate(() => document.querySelector("sl-exam-live").dataset.mode), "polling", "updated by a snapshot");
  });

  test("the live view of a sitting can be opened before it opens, and shows the first start as it happens", async () => {
    written = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Live early", questionIds: questions.map((q) => q.id) } })).json;
    sitting = (
      await fetchAs(teacher, `/exam/api/tests/${written.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() + 10 * 60000).toISOString(), closesAt: new Date(Date.now() + 60 * 60000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    await openPage(teacher.page, `/exam/tests/${written.id}`, `${sittingRow(sitting.id)}[data-state="scheduled"] a[href="/exam/sittings/${sitting.id}/live"]`);
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, "#markdown-content");
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
    const head = await teacher.page.evaluate(() => ({
      badge: document.querySelector(".sl-exam-live-badge").textContent,
      window: document.querySelector(".sl-exam-live-window").textContent,
      clock: document.querySelector(".sl-exam-live-clock").textContent,
      first: document.querySelector("sl-exam-live .sl-exam-live-head") === document.querySelector("sl-exam-live .sl-exam").firstElementChild,
    }));
    assert.equal(head.badge, "Not open yet");
    assert.match(head.window, /opens in (9|10):\d\d$/, head.window);
    assert.match(head.clock, /\d{1,2}:\d\d:\d\d/, "the server's time, in the viewer's time zone");
    assert.ok(head.first, "the state stands at the top");
    assert.deepEqual(await studentRow(), { status: "not started", focus: "–" });
    assert.equal((await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).status, 404, "nobody writes before it opens");
    // The sitting opens.
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE sitting SET opens_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), sitting.id);
    } finally {
      db.close();
    }
    await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 5000 }, student.username.toLowerCase());
    await teacher.page.waitForFunction(() => document.querySelector(".sl-exam-live-badge").textContent === "Live", { timeout: 3000 });
    assert.match(await teacher.page.$eval(".sl-exam-live-window", (el) => el.textContent), /closes in \d+:\d\d$/);
    const focus = await teacher.page.$eval(`sl-exam-live tr[data-username="${student.username.toLowerCase()}"] .sl-exam-live-focus`, (td) => ({ level: td.dataset.level, share: td.querySelector(".sl-exam-live-share").textContent }));
    assert.deepEqual(focus, { level: "good", share: "100,0\u00a0%" }, "never left: a full green bar, one decimal in the session's format");
  });

  test("the view for the class shows state, window, time left and clock, without navigation and without a name", async () => {
    await openLive("Live screen");
    const fromList = async (reference) => {
      await openPage(teacher.page, `${reference}`, `a.sl-exam-screen-link[href="/exam/sittings/${sitting.id}/screen"]`);
      return teacher.page.$eval(`a.sl-exam-screen-link[href="/exam/sittings/${sitting.id}/screen"]`, (a) => a.getAttribute("target"));
    };
    assert.equal(await fromList(`/exam/tests?course=${course.id}`), "_blank", "the online tests' list links the class screen in a new window");
    assert.equal(await fromList(`/exam/tests/${written.id}`), "_blank", "and so does the test's page");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, ".sl-exam-live-screen-link");
    assert.equal(
      await teacher.page.$eval(".sl-exam-live-screen-link", (a) => [a.getAttribute("href"), a.getAttribute("target")].join(" ")),
      `/exam/sittings/${sitting.id}/screen _blank`
    );
    await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/screen`, "sl-exam-live");
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "polling", { timeout: 20000 });
    const seen = await teacher.page.evaluate(() => ({
      navigation: Boolean(document.querySelector("#topbar, #sidebar, .sl-exam-bar")),
      list: Boolean(document.querySelector("sl-exam-live table, sl-exam-live button")),
      colours: Boolean(document.querySelector("sl-exam-live [data-tone], sl-exam-live [data-flag], .sl-exam-legend")),
      badge: document.querySelector(".sl-exam-live-badge").textContent,
      label: document.querySelector(".sl-exam-screen-label").textContent,
      remaining: document.querySelector(".sl-exam-screen-remaining").textContent,
      clock: document.querySelector(".sl-exam-screen-clock").textContent,
      summary: document.querySelector(".sl-exam-live-summary").textContent,
      text: document.body.innerText,
      size: parseFloat(getComputedStyle(document.querySelector(".sl-exam-screen-remaining")).fontSize),
    }));
    assert.equal(seen.navigation, false, "no top bar, sidebar or module bar");
    assert.equal(seen.list, false, "no list and nothing to click");
    assert.equal(seen.colours, false, "no row colours and no legend");
    assert.deepEqual([seen.badge, seen.label], ["Live", "Start window closes in"]);
    assert.match(seen.remaining, /^\d+:\d\d$/);
    assert.match(seen.clock, /\d{1,2}:\d\d:\d\d/);
    assert.match(seen.summary, /1 writing/);
    assert.ok(!seen.text.toLowerCase().includes(student.username.toLowerCase()), "no name on the screen");
    assert.ok(seen.size >= 64, `the time left is large: ${seen.size}px`);
    assert.deepEqual(await fetchAs(student, `/exam/sittings/${sitting.id}/screen`), await fetchAs(student, absent), "a student finds no page");
  });

  test("the view for the class counts a start and a submission within seconds, without a reload", async () => {
    await openLive("Live screen counts");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/screen`, ".sl-exam-screen .sl-exam-live-summary");
    const summary = () => teacher.page.$eval(".sl-exam-live-summary", (p) => p.textContent);
    const first = await summary();
    assert.match(first, /^0 writing · 0 submitted · \d+ not started$/, first);
    const roster = Number(first.match(/(\d+) not started/)[1]);
    const counted = (text) =>
      teacher.page.waitForFunction((text) => document.querySelector(".sl-exam-live-summary")?.textContent === text, { timeout: 10000, polling: 250 }, text);
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await counted(`1 writing · 0 submitted · ${roster - 1} not started`);
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    await counted(`0 writing · 1 submitted · ${roster - 1} not started`);
  });

  test("the view for the class waits through a failed snapshot, says so, draws the next one, and reloads after an ended session", async () => {
    await openLive("Live screen waits");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/screen`, "sl-exam-live");
    const polling = () => teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "polling", { timeout: 20000, polling: 250 });
    await polling();
    /** The next snapshots fail as `failures` says: a status, or "network". */
    const failNext = (failures) =>
      teacher.page.evaluate((failures) => {
        const real = window.fetch;
        window.fetch = (input, init) => {
          // The class's snapshot, the one without teacher notes.
          if (String(input).endsWith("/live?screen=1") && failures.length > 0) {
            const failure = failures.shift();
            return failure === "network"
              ? Promise.reject(new TypeError("Failed to fetch"))
              : Promise.resolve(new Response(JSON.stringify({ error: "Failed" }), { status: Number(failure), headers: { "Content-Type": "application/json" } }));
          }
          return real(input, init);
        };
      }, failures);
    const connection = () => teacher.page.$eval(".sl-exam-screen-connection", (el) => el.textContent);
    assert.equal(await connection(), "", "while its updates succeed it says nothing about them");
    await failNext(["500", "network"]);
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "waiting", { timeout: 10000, polling: 250 });
    assert.match(await teacher.page.$eval("sl-exam-live .sl-exam-live-state", (el) => el.textContent), /waiting for the connection/);
    assert.match(await connection(), /waiting for the connection…/);
    await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
    await teacher.page.waitForFunction(() => /^1 writing/.test(document.querySelector(".sl-exam-live-summary")?.textContent), { timeout: 20000, polling: 250 });
    assert.equal(await teacher.page.evaluate(() => document.querySelector("sl-exam-live").dataset.mode), "polling", "updating again");
    assert.equal(await connection(), "", "and the line is gone again");

    // An ended session: the page goes through the login and comes back polling.
    const reloaded = teacher.page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 });
    await failNext(["401"]);
    await reloaded;
    await polling();
    assert.equal(new URL(teacher.page.url()).pathname, `/exam/sittings/${sitting.id}/screen`);
    assert.match(await teacher.page.$eval(".sl-exam-live-summary", (p) => p.textContent), /^1 writing/);
  });

  test("a sitting that is over links its live view, not the view for the class, and the live view shows each focus record", async () => {
    await openLive("Live after");
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    const setFocus = (count, ms) => {
      const { db } = openDatabase(run.databasePath);
      try {
        db.prepare("UPDATE attempt SET focus_count = ?, focus_ms = ? WHERE id = ?").run(count, ms, writing.attempt);
      } finally {
        db.close();
      }
    };
    setFocus(2, 252000);
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(new Date(Date.now() - 3 * 3600000).toISOString(), new Date(Date.now() - 3600000).toISOString(), sitting.id);
    } finally {
      db.close();
    }
    const links = async (reference, item) => {
      await openPage(teacher.page, `${reference}`, item);
      return teacher.page.$eval(item, (li) => ({
        live: li.querySelector("a.sl-exam-live-link")?.getAttribute("href") ?? null,
        screen: Boolean(li.querySelector(".sl-exam-screen-link")),
      }));
    };
    const expected = { live: `/exam/sittings/${sitting.id}/live`, screen: false };
    assert.deepEqual(await links(`/exam/tests?course=${course.id}`, `tr[data-test="${written.id}"] li[data-state="over"]`), expected, "the course's list");
    const row = await teacher.page.$eval(`tr[data-test="${written.id}"]`, (tr) => ({
      timing: tr.dataset.timing,
      tone: tr.dataset.tone,
      title: tr.title,
      background: getComputedStyle(tr.cells[1]).backgroundColor,
      legend: [...document.querySelectorAll(".sl-exam-tests .sl-exam-legend-item")].map((item) => item.dataset.timing),
    }));
    assert.deepEqual(
      [row.timing, row.tone, row.title, row.legend],
      ["done", "good", "done", ["open", "soon", "later", "done"]],
      "a test whose only sitting is over is done in the list, with the legend above"
    );
    assert.notEqual(row.background, "rgba(0, 0, 0, 0)", "and its row is coloured");
    assert.deepEqual(await links(`/exam/tests/${written.id}`, `${sittingRow(sitting.id)}[data-state="over"]`), expected, "the test's page");

    await click(teacher.page, `${sittingRow(sitting.id)} a.sl-exam-live-link`);
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "submitted", { timeout: 20000 }, student.username.toLowerCase());
    const seen = await teacher.page.evaluate((u) => ({
      badge: document.querySelector(".sl-exam-live-badge").textContent,
      focus: document.querySelector(`sl-exam-live tr[data-username="${u}"] .sl-exam-live-share`).textContent.trim(),
      others: [...document.querySelectorAll(`sl-exam-live tbody tr[data-username]:not([data-username="${u}"])`)].map((row) => [row.dataset.status, row.querySelector(".sl-exam-live-focus").textContent.trim()]),
      window: [...document.querySelectorAll(".sl-exam-live-end, .sl-exam-live-extend, .sl-exam-live-extend-start, .sl-exam-live-extend-writing")].some((button) => button.offsetParent !== null),
      screen: document.querySelector(".sl-exam-live-screen-link")?.offsetParent != null,
    }), student.username.toLowerCase());
    assert.equal(seen.badge, "Over");
    assert.match(seen.focus, /^\d+,\d %$/, seen.focus);
    assert.equal(await liveFocusLog(teacher.page, student.username.toLowerCase()), "left 2×, 4 min 12 s", "the focus log in the details");
    assert.ok(seen.others.every(([status, focus]) => status === "not started" && focus === "–"), JSON.stringify(seen.others));
    assert.equal(await liveMenuOffers(teacher.page, student.username.toLowerCase(), "release"), false, "no Unbind");
    assert.equal(seen.window, false, "no End now and no extension");
    assert.equal(seen.screen, false, "no link to the view for the class");

    const shownAs = async (count, ms) => {
      setFocus(count, ms);
      await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
      return liveFocusLog(teacher.page, student.username.toLowerCase());
    };
    assert.equal(await shownAs(2, 300000), "left 2×, 5 min", "whole minutes");
    assert.equal(await shownAs(3, 47000), "left 3×, 47 s", "below a minute in seconds");
    assert.equal(await shownAs(1, 60000), "left 1×, 1 min");
  });

  test("the live view shows the suspicious signal apart from the focus figures, and a missing heartbeat only while it lasts", async () => {
    await openLive("Live suspicious");
    const username = student.username.toLowerCase();
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 10000 }, username);
    // Every figure stands in the participant's details, open for the whole check.
    const details = await liveDetails(teacher.page, username);
    const cell = `${details} .sl-exam-live-suspicious`;
    const write = (sql, ...values) => {
      const { db } = openDatabase(run.databasePath);
      try {
        db.prepare(sql).run(...values);
      } finally {
        db.close();
      }
    };
    const shown = async () => {
      await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
      return teacher.page.$eval(cell, (el) => [el.dataset.suspicious, el.innerText.trim()]);
    };
    const colour = () =>
      teacher.page.$eval(`sl-exam-live tr[data-username="${username}"]`, (tr) => ({ tone: tr.dataset.tone ?? null, flag: tr.dataset.flag ?? null, title: tr.title, opacity: getComputedStyle(tr).opacity }));
    // Each sign carries its own explanation; the row carries none (live-view-and-seating-plan D4).
    const signTitles = () =>
      teacher.page.$$eval(`${details} .sl-exam-live-suspicious > span, ${details} .sl-exam-live-tick > span`, (spans) =>
        spans.map((span) => [span.className.split(" ")[0], span.classList.contains("sl-exam-explained") && span.title.length > 40])
      );
    write("UPDATE attempt SET beat_at = ? WHERE id = ?", new Date().toISOString(), writing.attempt);
    assert.deepEqual(await shown(), ["0", "–"], "a clean attempt shows no sign");
    assert.deepEqual(await colour(), { tone: null, flag: null, title: "", opacity: "1" }, "a writing row is neutral");
    assert.deepEqual(
      await teacher.page.$$eval(".sl-exam-live-legend .sl-exam-legend-item", (items) => items.map((item) => [item.dataset.tone ?? null, item.dataset.now ?? null, item.dataset.flag ?? null, item.textContent])),
      [
        ["good", null, null, "submitted"],
        [null, "1", null, "sign right now"],
        [null, null, "warn", "suspicious signal or tick rate down"],
        [null, null, null, "Flagged: writes, and a sign is current, was recorded, or the clean share is not green"],
      ],
      "the legend names the green row, the red row, the amber stripe and who is flagged"
    );

    const tickCell = `${details} .sl-exam-live-tick`;
    const tick = () => teacher.page.$eval(tickCell, (el) => [el.dataset.down, el.innerText.trim()]);
    assert.deepEqual(await tick(), ["0", "–"], "no tick rate before the first span");
    assert.equal(
      await teacher.page.$eval(tickCell, (span) => span.closest(".sl-exam-live-detail").querySelector(".sl-exam-live-detail-label").textContent),
      "Tick rate",
      "a figure of its own in the details"
    );
    write("UPDATE attempt SET tick_share = 970 WHERE id = ?", writing.attempt);
    await shown();
    assert.deepEqual(await tick(), ["0", "97\u00a0%"], "the share while writing, no warning, in the locale's percent like every share of the view");
    assert.deepEqual((await colour()).flag, null, "a normal tick rate does not flag the row");

    write("UPDATE attempt SET tamper_detail = 'visibilityState,hasFocus', hidden_count = 2, hidden_ms = 90000, out_count = 1, out_ms = 25000, fullscreen_unavailable = 1 WHERE id = ?", writing.attempt);
    const [, text] = await shown();
    assert.equal(text, "browser manipulated (visibilityState, hasFocus) · hidden by timing 2×, 1 min 30 s · out of full screen 1×, 25 s · full screen not available");
    assert.deepEqual(
      await colour(),
      { tone: null, flag: "warn", title: "", opacity: "1" },
      "a suspicious row is flagged, carries no tooltip of its own, and is not tinted"
    );
    assert.deepEqual(
      await signTitles(),
      [["sl-exam-live-tampered", true], ["sl-exam-live-hidden", true], ["sl-exam-live-out", true], ["sl-exam-live-unavailable", true], ["sl-exam-live-tick-share", true]],
      "each sign explains itself"
    );
    write("UPDATE attempt SET tamper_detail = NULL, hidden_count = 0, hidden_ms = 0, out_count = 0, out_ms = 0, fullscreen_unavailable = 0, slow_count = 1, slow_ms = 40000, tick_share = 200 WHERE id = ?", writing.attempt);
    assert.deepEqual(await shown(), ["0", "–"], "tick rate down is not a suspicious sign");
    assert.deepEqual(await tick(), ["1", "Tickrate Down! 1×, 40 s · 20\u00a0%"], "the red warning with the share beside it");
    assert.deepEqual([(await colour()).flag, (await colour()).title], ["warn", ""], "tick rate down flags the row like a suspicious sign");
    assert.deepEqual(await signTitles(), [["sl-exam-live-tickdown", true], ["sl-exam-live-tick-share", true]], "the warning and the share explain themselves");
    assert.equal(await teacher.page.$eval(`${tickCell} .sl-exam-live-tickdown`, (el) => getComputedStyle(el).color), "rgb(192, 57, 43)", "in red");
    // The stream's tick carries the share without a snapshot.
    write("UPDATE attempt SET tick_share = 1000 WHERE id = ?", writing.attempt);
    await teacher.page.waitForFunction((selector) => /100\u00a0%$/.test(document.querySelector(selector).innerText), { timeout: 12000, polling: 250 }, tickCell);
    write("UPDATE attempt SET tamper_detail = 'visibilityState,hasFocus', hidden_count = 2, hidden_ms = 90000 WHERE id = ?", writing.attempt);
    await shown();
    assert.match(await teacher.page.$eval(`${details} .sl-exam-live-left-page`, (el) => el.textContent), /never left/, "the focus figures are unchanged");

    write("UPDATE attempt SET beat_at = ? WHERE id = ?", new Date(Date.now() - 45000).toISOString(), writing.attempt);
    assert.match((await shown())[1], /no heartbeat for 4[5-7] s$/);
    // The stream's tick brings the next heartbeat without a snapshot.
    write("UPDATE attempt SET beat_at = ? WHERE id = ?", new Date().toISOString(), writing.attempt);
    await teacher.page.waitForFunction((selector) => !/no heartbeat/.test(document.querySelector(selector).innerText), { timeout: 12000, polling: 250 }, cell);

    write("UPDATE attempt SET beat_at = ? WHERE id = ?", new Date(Date.now() - 600000).toISOString(), writing.attempt);
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "submitted", { timeout: 10000 }, username);
    const after = await teacher.page.$eval(cell, (el) => el.innerText);
    assert.match(after, /browser manipulated/, "kept after the attempt");
    assert.deepEqual(await tick(), ["1", "Tickrate Down! 1×, 40 s"], "after the attempt the figures without the share");
    assert.doesNotMatch(after, /no heartbeat/, "no heartbeat warning once submitted");
    const submitted = await colour();
    assert.deepEqual([submitted.tone, submitted.flag, submitted.opacity], ["good", "warn", "1"], "a submitted row is green at full opacity and keeps the flag");
  });

  test("the live view orders flagged, writing, not started and submitted, then by the clean share, lowest first, then by name, and holds still under the mouse on a button", async () => {
    await openLive("Live sorting");
    const username = student.username.toLowerCase();
    const rows = () => liveOrder(teacher.page);
    const byName = await rows();
    assert.ok(byName.length > 1, "more than one participant");
    assert.equal(await teacher.page.$("sl-exam-live select"), null, "no choice of order");
    await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 5000 }, username);
    const others = byName.filter((u) => u !== username);
    await teacher.page.waitForFunction((u) => document.querySelector("sl-exam-live tbody tr[data-username]")?.dataset.username === u, { timeout: 2000 }, username);
    assert.deepEqual(await rows(), [username, ...others], "writing first, not started after");
    // Writing participants of their own, all 10 minutes into the attempt, so
    // the clean share and the times out of focus order alike.
    const synthetic = (figures, { status = "writing", minutes = 10 } = {}) =>
      teacher.page.evaluate(
        (u, figures, status, minutes) => {
          const view = document.querySelector("sl-exam-live");
          const base = view.participants.get(u);
          const startedAt = new Date(Date.now() - minutes * 60000).toISOString();
          const submittedAt = status === "submitted" ? new Date().toISOString() : null;
          for (const [name, own] of Object.entries(figures)) {
            view.participants.set(name, { ...base, username: name, status, startedAt, submittedAt, away: false, focusCount: 0, focusMs: 0, hiddenMs: 0, outMs: 0, slowMs: 0, ...own, at: performance.now() });
            view.order.set(name, view.order.size);
            view.body.append(view.row(name));
          }
          view.sort();
        },
        username,
        figures,
        status,
        minutes
      );
    const among = async (prefix) => (await rows()).filter((u) => u.startsWith(prefix));
    // Hidden by timing counts for the order: 3 min hidden comes before 20 s away by the focus log.
    await synthetic({ "zy-away": { focusCount: 1, focusMs: 20000 }, "zy-hidden": { hiddenMs: 180000 } });
    assert.deepEqual(await among("zy-"), ["zy-hidden", "zy-away"], "the time hidden by timing lowers the clean share");
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
    // Full screen and tick rate count for the order: tick rate down 60 s, out of full screen 40 s, away 20 s.
    await synthetic({ "zz-away": { focusCount: 1, focusMs: 20000 }, "zz-out": { outMs: 40000 }, "zz-slow": { slowMs: 60000 } });
    assert.deepEqual(await among("zz-"), ["zz-slow", "zz-out", "zz-away"], "tick rate down, then out of full screen, then away by the focus log");
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
    // A short attempt that was mostly suspicious comes first, although its suspicious time is shorter.
    await synthetic({ "zx-long": { outMs: 600000 } }, { status: "submitted", minutes: 50 });
    await synthetic({ "zx-short": { focusCount: 2, focusMs: 150000, outMs: 300000 } }, { status: "submitted", minutes: 9 });
    assert.deepEqual(await among("zx-"), ["zx-short", "zx-long"], "7 min 30 s of 9 before 10 min of 50");
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
    // With the mouse on the row's menu the rows stay put, and follow once it
    // leaves. The row on top - the one who writes - is sent to the bottom:
    // submitted, after every one not started.
    await teacher.page.hover(liveRowButton(username));
    await teacher.page.evaluate((u) => {
      const view = document.querySelector("sl-exam-live");
      Object.assign(view.participants.get(u), { status: "submitted", submittedAt: new Date().toISOString(), focusMs: 0, hiddenMs: 0, outMs: 0, slowMs: 0, away: false });
      view.sort();
    }, username);
    assert.deepEqual(await rows(), [username, ...others], "held while the mouse is on a button");
    await teacher.page.mouse.move(0, 0);
    await teacher.page.waitForFunction((u) => [...document.querySelectorAll("sl-exam-live tbody tr[data-username]")].at(-1)?.dataset.username === u, { timeout: 2000 }, username);
    assert.deepEqual(await rows(), [...others, username], "sorted once it leaves");
  });

  /** Participants of their own in the open live view, `minutes` into their attempt, drawn as rows. */
  const syntheticRows = (figures, { status = "writing", minutes = 10 } = {}) =>
    teacher.page.evaluate(
      (u, figures, status, minutes) => {
        const view = document.querySelector("sl-exam-live");
        const base = view.participants.get(u);
        const startedAt = new Date(Date.now() - minutes * 60000).toISOString();
        const submittedAt = status === "submitted" ? new Date(Date.parse(startedAt) + minutes * 60000).toISOString() : null;
        for (const [name, own] of Object.entries(figures)) {
          view.participants.set(name, { ...base, username: name, status, startedAt, submittedAt, away: false, focusCount: 0, focusMs: 0, hiddenMs: 0, outMs: 0, slowMs: 0, grade: null, ...own, at: performance.now() });
          view.order.set(name, view.order.size);
          view.body.append(view.row(name));
        }
        view.sort();
      },
      student.username.toLowerCase(),
      figures,
      status,
      minutes
    );
  const cleanCell = async (username) => ({
    ...(await teacher.page.$eval(`sl-exam-live tr[data-username="${username}"] .sl-exam-live-focus`, (td) => ({
      share: td.querySelector(".sl-exam-live-share").textContent,
      level: td.dataset.level,
    }))),
    log: await liveFocusLog(teacher.page, username),
  });

  test("the clean share counts all four signs once each, beside the focus log's own figure", async () => {
    await openLive("Live clean share");
    await syntheticRows({ "zc-out": { outMs: 120000 } }, { status: "submitted" });
    assert.deepEqual(await cleanCell("zc-out"), { share: "80,0\u00a0%", level: "warn", log: "never left" }, "2 of 10 minutes out of full screen");
    await syntheticRows({ "zc-four": { focusCount: 1, focusMs: 60000, hiddenMs: 30000, outMs: 60000, slowMs: 30000 } }, { status: "submitted" });
    assert.deepEqual(await cleanCell("zc-four"), { share: "70,0\u00a0%", level: "warn", log: "left 1×, 1 min" }, "all four, none twice");
    await syntheticRows({ "zc-clean": {} }, { status: "submitted" });
    assert.deepEqual(await cleanCell("zc-clean"), { share: "100,0\u00a0%", level: "good", log: "never left" }, "a clean attempt");
    assert.match(
      await teacher.page.$eval(`sl-exam-live tr[data-username="zc-four"] .sl-exam-live-focus`, (td) => td.title),
      /^Clean 70,0\u00a0%: 7:00 of 10:00 without a sign\.\n/,
      "its tooltip names the clean time of the elapsed"
    );

    // A real attempt: the time out of full screen comes with the stream's beats, without a change of its own.
    const username = student.username.toLowerCase();
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 10000 }, username);
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE attempt SET started_at = ?, out_ms = 60000, beat_at = ? WHERE id = ?").run(new Date(Date.now() - 120000).toISOString(), new Date().toISOString(), writing.attempt);
    } finally {
      db.close();
    }
    await teacher.page.waitForFunction(
      (u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.querySelector(".sl-exam-live-focus")?.dataset.level === "bad",
      { timeout: 12000, polling: 250 },
      username
    );
  });

  test("every header, legend entry and sign of the live view explains itself, in the reader's language", async () => {
    await openLive("Live explanations");
    const explained = () =>
      teacher.page.evaluate(() => ({
        headers: [...document.querySelectorAll("sl-exam-live thead th")].map((th) => [th.textContent, th.classList.contains("sl-exam-explained"), th.title.length > 20]),
        legend: [...document.querySelectorAll(".sl-exam-live-legend .sl-exam-legend-item")].every((item) => item.classList.contains("sl-exam-explained") && item.title.length > 20),
        clean: document.querySelector("sl-exam-live thead th:nth-child(4)").title,
      }));
    const english = await explained();
    assert.deepEqual(
      english.headers.map(([label]) => label),
      ["Student", "Status", "Time left", "Clean", "Sign", "Grade", "Browser", "Teacher note", "Actions"]
    );
    assert.ok(english.headers.every(([, marked, long]) => marked && long), JSON.stringify(english.headers));
    assert.ok(english.legend, "every legend entry");
    assert.match(english.clean, /share of the attempt so far.*none of the four signs.*Green above 98 %, yellow from 70 %, red below/s);
    await syntheticRows({ "ze-out": { outCount: 11, outMs: 295000 } });
    assert.match(
      await teacher.page.$eval(`${await liveDetails(teacher.page, "ze-out")} .sl-exam-live-out`, (span) => span.title),
      /stretches in which the page had focus but was not in full screen.*sum of those stretches.*already counted as away by the focus log or as hidden by timing is not counted here.*never changes the grade/s,
      "out of full screen 11×, 4 min 55 s explains itself"
    );
    await setPreferences(teacher, { lang: "de" });
    try {
      await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, "sl-exam-live thead th");
      const german = await explained();
      assert.equal(german.headers[3][0], "Unauffällig");
      assert.ok(german.headers.every(([, marked, long]) => marked && long));
      assert.match(german.clean, /Anteil des bisherigen Versuchs/, "in German");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("a row shows the grade so far set apart while writing, following each saved answer; the final grade once submitted; the class's view gets none of it", async () => {
    await openLive("Live grade");
    const username = student.username.toLowerCase();
    const cell = `sl-exam-live tr[data-username="${username}"] .sl-exam-live-grade`;
    const grade = () =>
      teacher.page.$eval(cell, (td) => ({
        text: td.textContent,
        points: td.title.split("\n")[0],
        running: td.classList.contains("sl-exam-live-grade-running"),
        italic: getComputedStyle(td).fontStyle === "italic",
      }));
    assert.equal((await grade()).text, "–", "not started");
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 10000 }, username);
    const live = async () => (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username);
    const start = await live();
    assert.deepEqual([start.runningScore, start.questionCount, start.grade], [0, questions.length, null]);
    await teacher.page.waitForFunction((c) => document.querySelector(c)?.textContent !== "–", { timeout: 10000 }, cell);
    assert.deepEqual(await grade(), { text: String(start.runningGrade), points: `so far: 0 / ${questions.length}`, running: true, italic: true }, "the lowest grade, set apart");
    assert.match(await teacher.page.$eval(cell, (td) => td.title), /Grade if submitted now.*unanswered questions count as wrong/s, "its own explanation");
    // A correct answer to the first question, saved as the student's page saves it.
    const { db: lookup } = openDatabase(run.databasePath);
    let correct;
    try {
      correct = lookup
        .prepare(
          `SELECT t.token FROM attempt_token t JOIN test_answer a ON a.id = t.test_answer_id
           JOIN attempt_question aq ON aq.attempt_id = t.attempt_id AND aq.test_question_id = a.test_question_id
           WHERE t.attempt_id = ? AND aq.position = 0 AND a.correct = 1`
        )
        .all(writing.attempt)
        .map((row) => row.token);
    } finally {
      lookup.close();
    }
    assert.equal((await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/1`, { method: "PUT", body: { tokens: correct } })).status, 200);
    await teacher.page.waitForFunction((c) => document.querySelector(c)?.title.startsWith("so far: 1 /"), { timeout: 10000 }, cell);
    const after = await live();
    assert.equal(after.runningScore, 1, "a correct answer adds its points");
    assert.deepEqual(await grade(), { text: String(after.runningGrade), points: `so far: 1 / ${questions.length}`, running: true, italic: true }, "followed without a reload");
    const writingScreen = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live?screen=1`);
    assert.doesNotMatch(JSON.stringify(writingScreen.json), /"grade"|"score"|"questionCount"|"runningScore"|"runningGrade"/, "the class's view loads no grade so far");
    const studentView = (await fetchAs(student, `/exam/api/attempts/${writing.attempt}`)).json;
    assert.doesNotMatch(JSON.stringify(studentView), /"grade"|"score"|"runningScore"|"runningGrade"/, "the student is not shown it");
    // Ended for everyone: the attempt is submitted with its saved answers, as at a deadline.
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" })).status, 200);
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "submitted", { timeout: 10000 }, username);
    const shown = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username);
    await teacher.page.waitForFunction((u, g) => document.querySelector(`sl-exam-live tr[data-username="${u}"] .sl-exam-live-grade`)?.textContent === g, { timeout: 10000 }, username, String(shown.grade));
    assert.deepEqual(
      await grade(),
      { text: String(shown.grade), points: `${shown.score} / ${shown.questionCount}`, running: false, italic: false },
      "the final grade, not set apart, the points out of the total on hover"
    );
    assert.equal(shown.grade, after.runningGrade, "the last grade so far is the final grade");
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE attempt SET score = 14.5, question_count = 18 WHERE id = ?").run(writing.attempt);
    } finally {
      db.close();
    }
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
    assert.equal((await grade()).points, "14,5 / 18", "in the session's number format");
    const screen = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live?screen=1`);
    assert.doesNotMatch(JSON.stringify(screen.json), /"grade"|"score"|"questionCount"|"runningScore"|"runningGrade"/, "the class's view loads no grade and no points");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/screen`, ".sl-exam-screen .sl-exam-live-summary");
    assert.equal(await teacher.page.$(".sl-exam-live-grade, .sl-exam-seat-grade"), null, "and its page shows none");
  });

  test("a writing row is red while a sign is current, without pulsing, and neutral again once it is over", async () => {
    await openLive("Live right now");
    const username = student.username.toLowerCase();
    const row = `sl-exam-live tr[data-username="${username}"]`;
    const red = () =>
      teacher.page.$eval(row, (tr) => ({
        now: tr.dataset.now ?? null,
        flag: tr.dataset.flag ?? null,
        background: getComputedStyle(tr.cells[1]).backgroundColor,
        animation: getComputedStyle(tr.cells[1]).animationName,
      }));
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 10000 }, username);
    assert.equal((await red()).now, null, "a clean writing row is neutral");
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "away" } });
    await teacher.page.waitForFunction((r) => document.querySelector(r)?.dataset.now === "1", { timeout: 5000 }, row);
    const away = await red();
    assert.deepEqual([away.now, away.background, away.animation], ["1", "rgb(251, 227, 224)", "none"], "red at once, without pulsing");
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "back" } });
    await teacher.page.waitForFunction((r) => !document.querySelector(r)?.dataset.now, { timeout: 5000 }, row);

    // Out of full screen with the latest beat: red with the next regular update, neutral once a beat finds them back.
    const write = (sql, ...values) => {
      const { db } = openDatabase(run.databasePath);
      try {
        db.prepare(sql).run(...values);
      } finally {
        db.close();
      }
    };
    for (const sign of ["beat_out", "beat_hidden", "beat_slow"]) {
      write(`UPDATE attempt SET ${sign} = 1, out_count = 1, out_ms = 5000, beat_at = ? WHERE id = ?`, new Date().toISOString(), writing.attempt);
      await teacher.page.waitForFunction((r) => document.querySelector(r)?.dataset.now === "1", { timeout: 12000, polling: 250 }, row);
      write(`UPDATE attempt SET ${sign} = 0, beat_at = ? WHERE id = ?`, new Date().toISOString(), writing.attempt);
      await teacher.page.waitForFunction((r) => !document.querySelector(r)?.dataset.now, { timeout: 12000, polling: 250 }, row);
      // The count of the stretch reaches the view with its `suspicious` change; written here directly, a snapshot brings it.
      await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
      assert.deepEqual([(await red()).now, (await red()).flag], [null, "warn"], `${sign}: neutral again, with the amber stripe of the past sign`);
    }

    // A submitted row is never red, even with a sign left in its last beat.
    write("UPDATE attempt SET beat_out = 1 WHERE id = ?", writing.attempt);
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "submitted", { timeout: 10000 }, username);
    await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
    assert.equal((await red()).now, null);
  });

  test("the seating plan: dragging swaps and is saved, a bench moves, the bar's popup finds a student, and the live view shows the sitting on it", async () => {
    const page = teacher.page;
    const classId = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.classId;
    const path = `/exam/api/classes/${classId}/seating`;
    const username = student.username.toLowerCase();
    /** Drags from the centre of `from` to the centre of `to` (selectors, or `{ x, y }`), in steps, as a hand would. */
    // The whole room in view, just below the sticky bar, so both ends of a drag are on screen.
    const roomInView = () =>
      page.evaluate(() => {
        const room = document.querySelector(".sl-exam-seating");
        const bar = document.querySelector(".sl-exam-bar")?.getBoundingClientRect().bottom ?? 0;
        window.scrollBy(0, room.getBoundingClientRect().top - bar - 8);
      });
    const drag = async (from, to) => {
      await roomInView();
      const centre = async (target) => {
        if (typeof target !== "string") return target;
        const box = await (await page.waitForSelector(target, { timeout: 5000 })).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const [start, end] = [await centre(from), await centre(to)];
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 10, start.y + 10, { steps: 3 });
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
    };
    const seats = async () =>
      (await fetchAs(teacher, path)).json.benches.flatMap((bench) => bench.seats.map((person, side) => (person ? [`${bench.x},${bench.y},${side}`, person.username] : null)).filter(Boolean));
    if ((await fetchAs(teacher, path)).json) await fetchAs(teacher, path, { method: "DELETE" });
    try {
      // The class page leads to the plan; a class without one is offered one.
      await openPage(page, `/exam/classes/${classId}`, "a.sl-exam-class-seating");
      await click(page, "a.sl-exam-class-seating");
      await page.waitForSelector(".sl-exam-seating-create", { timeout: 10000 });
      await click(page, ".sl-exam-seating-create");
      await page.waitForSelector(".sl-exam-bench", { timeout: 10000 });
      assert.equal(await page.$$eval(".sl-exam-bench", (benches) => benches.length), 20, "the default layout");
      const front = (await fetchAs(teacher, path)).json.benches.find((bench) => bench.x === 1 && bench.y === 0);
      const second = (await fetchAs(teacher, path)).json.benches.find((bench) => bench.x === 3 && bench.y === 0);
      // The teacher's wall below the grid: row 0 is the bottom row, and the marker "Teacher" follows the grid.
      const layout = await page.evaluate((frontId) => {
        const room = document.querySelector(".sl-exam-seating-room");
        const marker = room.querySelector(".sl-exam-seating-front");
        const rows = [...document.querySelectorAll(".sl-exam-bench")].map((bench) => ({ y: Number(bench.dataset.y), top: bench.getBoundingClientRect().top }));
        return {
          last: room.querySelector(".sl-exam-seating-frame").lastElementChild === marker,
          markerText: marker.textContent,
          belowGrid: marker.getBoundingClientRect().top >= room.querySelector(".sl-exam-seating-grid").getBoundingClientRect().bottom - 1,
          frontLowest: rows.every((row) => row.y === 0 || row.top < document.querySelector(`.sl-exam-bench[data-bench-id="${frontId}"]`).getBoundingClientRect().top),
        };
      }, front.id);
      assert.deepEqual(layout, { last: true, markerText: "Teacher", belowGrid: true, frontLowest: true }, "the teacher's wall is below the grid, row 0 at the bottom");
      const seat = (bench, side) => `.sl-exam-seat[data-bench="${bench.id}"][data-side="${side}"]`;
      const others = (await fetchAs(teacher, path)).json.unseated.map((person) => person.username).filter((u) => u !== username);
      const other = others[0];
      await drag(`.sl-exam-seating-unseated .sl-exam-seat-card[data-username="${username}"]`, seat(front, 0));
      await page.waitForSelector(`${seat(front, 0)} .sl-exam-seat-card[data-username="${username}"]`, { timeout: 5000 });
      await drag(`.sl-exam-seating-unseated .sl-exam-seat-card[data-username="${other}"]`, seat(second, 1));
      await page.waitForSelector(`${seat(second, 1)} .sl-exam-seat-card[data-username="${other}"]`, { timeout: 5000 });
      // Onto the taken seat: the two swap.
      await drag(`${seat(front, 0)} .sl-exam-seat-card`, seat(second, 1));
      await page.waitForSelector(`${seat(front, 0)} .sl-exam-seat-card[data-username="${other}"]`, { timeout: 5000 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(".sl-exam-bench", { timeout: 10000 });
      assert.deepEqual(
        await page.evaluate((a, b) => [document.querySelector(`${a} .sl-exam-seat-card`)?.dataset.username, document.querySelector(`${b} .sl-exam-seat-card`)?.dataset.username], seat(front, 0), seat(second, 1)),
        [other, username],
        "swapped, and still so after reloading"
      );
      // A bench with both on it, dragged one row back onto free cells.
      assert.equal(await page.$$eval(".sl-exam-bench-grip", (grips) => grips.length), 20, "every bench has its grip");
      // Taken by its grip, with both seats taken; dropped where its left half covers cell 3,1.
      await roomInView();
      const grip = await (await page.$(`.sl-exam-bench[data-bench-id="${second.id}"] .sl-exam-bench-grip`)).boundingBox();
      const bench = await (await page.$(`.sl-exam-bench[data-bench-id="${second.id}"]`)).boundingBox();
      const cell = await (await page.$(`.sl-exam-seating-cell[data-cell="3,1"]`)).boundingBox();
      const from = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
      await drag(from, { x: from.x + (cell.x - bench.x), y: from.y + (cell.y - bench.y) });
      await page.waitForSelector(`.sl-exam-bench[data-bench-id="${second.id}"][data-y="1"]`, { timeout: 5000 });
      assert.deepEqual((await seats()).find(([, u]) => u === username), ["3,1,1", username], "the student moved with the bench");

      // The bar's popup, from its Misc list (planning-names-and-tabs): opened, highlights while typing, closes on Esc.
      assert.equal(await page.$(".sl-exam-bar-seating"), null, "the bar carries no separate seating button");
      await chooseInMenu(page, "misc", "seating", { navigate: false });
      await page.waitForSelector(".sl-exam-seating-popup .sl-exam-bench", { timeout: 10000 });
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("sl-exam-seating-search")), true, "the search has the focus");
      // Typed: the student's family name. Whoever else matches every typed part, as the teacher search does, is highlighted too.
      const seated = (await fetchAs(teacher, path)).json.benches.flatMap((bench) => bench.seats).filter(Boolean);
      const typed = seated.find((person) => person.username === username).familyName.toLowerCase();
      await page.keyboard.type(typed);
      const fold = (text) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      const expected = Object.fromEntries(seated.map((person) => [person.username, fold([person.familyName, person.givenName, person.username].join(" ")).includes(typed) ? "1" : "0"]));
      const marks = await page.$$eval(".sl-exam-seating-popup .sl-exam-bench .sl-exam-seat-card", (cards) => Object.fromEntries(cards.map((card) => [card.dataset.username, card.dataset.match])));
      assert.equal(marks[username], "1", "the student typed for is highlighted");
      assert.deepEqual(marks, expected, "every other seat dimmed unless it matches too");
      const count = Object.values(expected).filter((mark) => mark === "1").length;
      await page.keyboard.type(" zzzz");
      assert.ok(Object.values(await page.$$eval(".sl-exam-seating-popup .sl-exam-bench .sl-exam-seat-card", (cards) => cards.map((card) => card.dataset.match))).every((mark) => mark === "0"), "a part nobody matches dims everyone");
      for (let i = 0; i < 5; i++) await page.keyboard.press("Backspace");
      assert.equal(await page.$eval(".sl-exam-seating-found", (el) => el.textContent), `${count} found`);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".sl-exam-seating-popup"), { timeout: 5000 });

      // The live view on the plan: status, share, grade and the red tint, from the same updates as the rows.
      await openLive("Live seating plan");
      await page.waitForSelector(".sl-exam-live-modes:not([hidden]) [data-mode=plan]", { timeout: 10000 });
      await click(page, ".sl-exam-live-modes [data-mode=plan]");
      const seatCard = `.sl-exam-live-plan .sl-exam-bench .sl-exam-seat-card[data-username="${username}"]`;
      await page.waitForSelector(seatCard, { visible: true, timeout: 5000 });
      // A seat's size, taken before anything is shown on it: the bar and the grade fit later without changing it.
      const sizeOf = () => page.$eval(seatCard, (card) => ({ width: card.offsetWidth, height: card.offsetHeight, overflows: card.scrollHeight > card.clientHeight + 1 }));
      const emptySize = await sizeOf();
      assert.equal(await page.$eval("sl-exam-live table.sl-exam-live-table", (table) => table.offsetParent === null), true, "the list gives way to the plan");
      assert.equal(await page.$eval(seatCard, (card) => card.dataset.status), "not started");
      const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
      await page.waitForFunction((s) => document.querySelector(s)?.dataset.status === "writing", { timeout: 10000 }, seatCard);
      assert.match(await page.$eval(seatCard, (card) => card.querySelector(".sl-exam-live-share")?.textContent ?? ""), /^100,0\u00a0%$/, "the clean share on the seat");
      // The grade so far on a writing seat, set apart as in the list, and the seat keeps its size.
      await page.waitForFunction((s) => document.querySelector(s)?.querySelector(".sl-exam-seat-grade.sl-exam-live-grade-running"), { timeout: 10000 }, seatCard);
      const runningGrade = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username).runningGrade;
      const runningSeat = await page.$eval(seatCard, (card) => ({ text: card.querySelector(".sl-exam-seat-grade").textContent, italic: getComputedStyle(card.querySelector(".sl-exam-seat-grade")).fontStyle, title: card.title }));
      assert.match(runningSeat.text, new RegExp(` ${runningGrade}$`), "the grade so far on the seat");
      assert.equal(runningSeat.italic, "italic");
      assert.match(runningSeat.title, /Grade \d \(so far: 0 \/ \d+\)\nGrade if submitted now/, "its tooltip line");
      assert.deepEqual(await sizeOf(), { ...emptySize, overflows: false }, "the seat keeps its size with the grade so far");
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "away" } });
      await page.waitForFunction((s) => document.querySelector(s)?.dataset.now === "1", { timeout: 5000 }, seatCard);
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/focus`, { method: "POST", body: { state: "back" } });
      await page.waitForFunction((s) => !document.querySelector(s)?.dataset.now, { timeout: 5000 }, seatCard);
      await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
      await page.waitForFunction((s) => document.querySelector(s)?.dataset.tone === "good", { timeout: 10000 }, seatCard);
      const grade = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username).grade;
      await page.waitForFunction((s) => !document.querySelector(s)?.querySelector(".sl-exam-live-grade-running"), { timeout: 10000 }, seatCard);
      assert.match(await page.$eval(seatCard, (card) => card.querySelector(".sl-exam-seat-grade")?.textContent ?? ""), new RegExp(` ${grade}$`), "the grade once submitted, no longer set apart");
      assert.match(await page.$eval(seatCard, (card) => card.title), /\n\nOn the seating plan:/, "hovering the seat explains it");
      assert.deepEqual(await sizeOf(), { ...emptySize, overflows: false }, "the seat keeps its size with the bar and the grade, and holds both");

      // Moved for the sitting by another page: the plan follows from the stream, the class's plan stays.
      const third = (await fetchAs(teacher, path)).json.benches.find((bench) => bench.x === 5 && bench.y === 0);
      const moved = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/seating/seats/${username}`, { method: "PUT", body: { benchId: third.id, side: 1 } });
      assert.deepEqual([moved.status, moved.json.own], [200, true]);
      await page.waitForSelector(`.sl-exam-live-plan .sl-exam-seat[data-bench="${third.id}"][data-side="1"] .sl-exam-seat-card[data-username="${username}"][data-tone="good"]`, { timeout: 10000 });
      await page.waitForSelector(".sl-exam-live-plan .sl-exam-seating-own", { visible: true, timeout: 5000 });
      assert.deepEqual((await seats()).find(([, u]) => u === username), ["3,1,1", username], "the class's plan is unchanged");
      assert.equal(await page.$(".sl-exam-live-plan .sl-exam-bench-grip"), null, "no bench is moved for a sitting");

      // The view for the class shows no plan.
      await openPage(page, `/exam/sittings/${sitting.id}/screen`, ".sl-exam-screen");
      assert.equal(await page.$(".sl-exam-seating, .sl-exam-seating-button, .sl-exam-live-modes"), null, "no plan on the view for the class");
    } finally {
      await page.evaluate(() => {
        try {
          window.localStorage.removeItem("sl-exam-live-mode");
        } catch {
          // Nothing kept.
        }
      });
      await fetchAs(teacher, path, { method: "DELETE" });
    }
  });

  test("where benches cannot move, the plan shows only the part of the room with benches, at the full grid's seat size", async () => {
    const page = teacher.page;
    const classId = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.classId;
    const path = `/exam/api/classes/${classId}/seating`;
    const username = student.username.toLowerCase();
    /** The grid's tracks, the bench's and the wall's place, as the plan in `scope` draws them. */
    const shape = (scope, benchId) =>
      page.evaluate(
        (scope, benchId) => {
          const root = document.querySelector(scope);
          const grid = root.querySelector(".sl-exam-seating-grid").getBoundingClientRect();
          const style = getComputedStyle(root.querySelector(".sl-exam-seating-grid"));
          const wall = root.querySelector(".sl-exam-seating-front").getBoundingClientRect();
          const room = root.querySelector(".sl-exam-seating-room").getBoundingClientRect();
          const bench = root.querySelector(`.sl-exam-bench[data-bench-id="${benchId}"]`).getBoundingClientRect();
          const lowest = Math.max(...[...root.querySelectorAll(".sl-exam-bench")].map((each) => each.getBoundingClientRect().bottom));
          const px = (tracks) => tracks.split(" ").map(parseFloat);
          return {
            columns: style.gridTemplateColumns.split(" ").length,
            rows: style.gridTemplateRows.split(" ").length,
            columnWidths: px(style.gridTemplateColumns),
            rowHeights: px(style.gridTemplateRows),
            rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
            roomWidth: room.width,
            cells: root.querySelectorAll(".sl-exam-seating-cell").length,
            benchWidth: bench.width,
            benchHeight: bench.height,
            lowestAtBottom: Math.abs(lowest - grid.bottom) <= 1,
            wallBelow: wall.top >= grid.bottom - 1 && wall.top - grid.bottom < 12,
            wallAsWide: Math.abs(wall.width - grid.width) <= 1 && Math.abs(wall.left - grid.left) <= 1,
            leftInRoom: Math.abs(grid.left - room.left) <= 1,
          };
        },
        scope,
        benchId
      );
    const popup = async () => {
      await openPage(page, `/exam/classes/${classId}/seating`, '.sl-exam-bar-menu[data-position="misc"]');
      await chooseInMenu(page, "misc", "seating", { navigate: false });
      await page.waitForSelector(".sl-exam-seating-popup .sl-exam-seating-unseated li", { timeout: 10000 });
    };
    const closePopup = async () => {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".sl-exam-seating-popup"), { timeout: 5000 });
    };
    if ((await fetchAs(teacher, path)).json) await fetchAs(teacher, path, { method: "DELETE" });
    try {
      // Benches in both far corners: the box is the whole room.
      await fetchAs(teacher, path, { method: "POST" });
      const corner = (await fetchAs(teacher, `${path}/benches`, { method: "POST", body: { x: 0, y: 8 } })).json.benches.find((bench) => bench.x === 0 && bench.y === 8);
      await fetchAs(teacher, `${path}/benches`, { method: "POST", body: { x: 10, y: 8 } });
      await popup();
      const full = await shape(".sl-exam-seating-popup", corner.id);
      assert.deepEqual([full.columns, full.rows, full.cells], [12, 9, 0], "benches in the corners: the whole room");
      await closePopup();

      // Benches only in grid columns 3 to 7 and rows 2 to 5, with column 5 an aisle and row 3 free between them.
      const kept = new Set(["3,2", "3,4"]);
      for (const bench of (await fetchAs(teacher, path)).json.benches) if (!kept.has(`${bench.x},${bench.y}`)) await fetchAs(teacher, `${path}/benches/${bench.id}`, { method: "DELETE" });
      for (const [x, y] of [[6, 2], [6, 4]]) await fetchAs(teacher, `${path}/benches`, { method: "POST", body: { x, y } });
      const plan = (await fetchAs(teacher, `${path}/benches`, { method: "POST", body: { x: 3, y: 5 } })).json;
      const front = plan.benches.find((bench) => bench.x === 3 && bench.y === 2);
      const back = plan.benches.find((bench) => bench.x === 6 && bench.y === 4);
      assert.equal(plan.benches.length, 5);
      await fetchAs(teacher, `${path}/seats/${username}`, { method: "PUT", body: { benchId: front.id, side: 0 } });
      /** Whether the lane at `narrow` is about a third of the others, and the others are alike. */
      const narrowAt = (sizes, narrow) => {
        const others = sizes.filter((_, i) => i !== narrow);
        return others.every((size) => Math.abs(size - others[0]) <= 1) && Math.abs(sizes[narrow] - others[0] / 3) <= 2;
      };

      await popup();
      const cut = await shape(".sl-exam-seating-popup", front.id);
      assert.deepEqual(
        { ...cut, benchWidth: undefined, benchHeight: undefined, columnWidths: undefined, rowHeights: undefined, rem: undefined, roomWidth: undefined },
        { columns: 5, rows: 4, cells: 0, benchWidth: undefined, benchHeight: undefined, columnWidths: undefined, rowHeights: undefined, rem: undefined, roomWidth: undefined, lowestAtBottom: true, wallBelow: true, wallAsWide: true, leftInRoom: true },
        "only the box's 5 columns and 4 rows, the front bench's row at the bottom, the wall directly below at the grid's width"
      );
      assert.ok(narrowAt(cut.columnWidths, 2), `the aisle, column 5, is a third as wide as the others (${cut.columnWidths.join(", ")})`);
      // The grid draws the wall's row at the bottom: rows 5, 4, 3, 2 from the top.
      assert.ok(narrowAt(cut.rowHeights, 2), `the free row 3 is a third as high as the others (${cut.rowHeights.join(", ")})`);
      assert.ok(Math.abs(cut.columnWidths[0] - full.columnWidths[0]) <= 1, `a full column as wide as in the full grid (${cut.columnWidths[0]} vs ${full.columnWidths[0]})`);
      assert.ok(Math.abs(cut.benchWidth - full.benchWidth) <= 1 && Math.abs(cut.benchHeight - full.benchHeight) <= 1, `a seat as large as in the full grid (${cut.benchWidth}×${cut.benchHeight} vs ${full.benchWidth}×${full.benchHeight})`);
      const rowOf = (benchId) => page.$eval(`.sl-exam-seating-popup .sl-exam-bench[data-bench-id="${benchId}"]`, (bench) => bench.style.gridRow);
      assert.deepEqual([await rowOf(front.id), await rowOf(back.id)], ["4", "2"], "the free row 3 stays between rows 2 and 4");
      await closePopup();

      // The editor of an open year keeps the whole room with its empty cells.
      await openPage(page, `/exam/classes/${classId}/seating`, ".sl-exam-seating .sl-exam-bench");
      const editor = await shape("sl-exam-seating", front.id);
      assert.deepEqual([editor.columns, editor.rows, editor.cells], [12, 9, 108], "the editor shows 12 × 9 cells");
      const alike = (sizes) => sizes.every((size) => Math.abs(size - sizes[0]) <= 1);
      assert.ok(alike(editor.columnWidths) && alike(editor.rowHeights), `the editor's cells are all of one size, the aisle and the free row too (${editor.columnWidths.join(", ")} / ${editor.rowHeights.join(", ")})`);

      // The live view: cut and narrow, the live view's smaller seat height, and a student still moves onto another seat.
      await openLive("Live cut plan");
      await page.waitForSelector(".sl-exam-live-modes:not([hidden]) [data-mode=plan]", { timeout: 10000 });
      await click(page, ".sl-exam-live-modes [data-mode=plan]");
      const card = `.sl-exam-live-plan .sl-exam-bench .sl-exam-seat-card[data-username="${username}"]`;
      await page.waitForSelector(card, { visible: true, timeout: 5000 });
      const live = await shape(".sl-exam-live-plan", front.id);
      // Dashed cells only in the full lanes: 4 full columns × 3 full rows.
      assert.deepEqual([live.columns, live.rows, live.cells, live.wallBelow, live.wallAsWide], [5, 4, 12, true, true], "the live plan is cut too, without cells in the narrow lanes");
      assert.ok(narrowAt(live.columnWidths, 2) && narrowAt(live.rowHeights, 2), `the aisle and the free row are narrow in the live plan (${live.columnWidths.join(", ")} / ${live.rowHeights.join(", ")})`);
      const liveRow = live.rowHeights[0] / live.rem;
      assert.ok([6.4, 10.4].some((former) => Math.abs(liveRow - former * 0.8) < 0.05), `the live view's seat height, 80 % of 6.4rem or 10.4rem (${liveRow}rem)`);
      // A full grid's column fills a twelfth of the room (11 gaps of 4px, at least 48rem); the live view's is 80 % of it.
      const liveFull = ((Math.max(live.roomWidth, 48 * live.rem) - 11 * 4) / 12) * 0.8;
      assert.ok(Math.abs(live.columnWidths[0] - liveFull) <= 1, `a live column 80 % as wide as a full grid's (${live.columnWidths[0]} vs ${liveFull})`);
      const target = `.sl-exam-live-plan .sl-exam-seat[data-bench="${back.id}"][data-side="1"]`;
      await page.evaluate(() => {
        const room = document.querySelector(".sl-exam-live-plan .sl-exam-seating");
        const bar = document.querySelector(".sl-exam-bar")?.getBoundingClientRect().bottom ?? 0;
        window.scrollBy(0, room.getBoundingClientRect().top - bar - 8);
      });
      const centre = async (selector) => {
        const box = await (await page.$(selector)).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const [start, end] = [await centre(card), await centre(target)];
      await page.mouse.move(start.x, start.y);
      await page.mouse.down();
      await page.mouse.move(start.x + 10, start.y + 10, { steps: 3 });
      await page.mouse.move(end.x, end.y, { steps: 8 });
      await page.mouse.up();
      await page.waitForSelector(`${target} .sl-exam-seat-card[data-username="${username}"]`, { timeout: 5000 });
      const arranged = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/seating`)).json;
      assert.equal(arranged.benches.find((bench) => bench.id === back.id).seats[1]?.username, username, "the move is saved for the sitting");

      // Without a bench, the popup says so and lists the class's students.
      for (const bench of (await fetchAs(teacher, path)).json.benches) await fetchAs(teacher, `${path}/benches/${bench.id}`, { method: "DELETE" });
      await popup();
      const empty = await page.evaluate(() => {
        const root = document.querySelector(".sl-exam-seating-popup");
        const note = root.querySelector(".sl-exam-seating-no-benches");
        return {
          note: note && !note.hidden ? note.textContent : null,
          gridShown: root.querySelector(".sl-exam-seating-frame").offsetParent !== null,
          unseated: [...root.querySelectorAll(".sl-exam-seating-unseated .sl-exam-seat-card")].map((each) => each.dataset.username),
        };
      });
      assert.equal(empty.note, "This plan has no benches.");
      assert.equal(empty.gridShown, false, "no grid and no wall");
      assert.ok(empty.unseated.includes(username), "the students are listed without a seat");
      await closePopup();
    } finally {
      await page.evaluate(() => {
        try {
          window.localStorage.removeItem("sl-exam-live-mode");
        } catch {
          // Nothing kept.
        }
      });
      await fetchAs(teacher, path, { method: "DELETE" });
    }
  });

  test("a teacher's note in the live view opens from its mark, keeps its line break, holds the row still while typed, and reaches a second view", async () => {
    await openLive("Live notes");
    const username = student.username.toLowerCase();
    const mark = liveNoteMark(username);
    const rows = () => liveOrder(teacher.page);
    const stored = async () => (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username).teacherNote;
    const markShows = (page = teacher.page) => page.$eval(mark, (button) => ({ filled: button.getAttribute("aria-pressed") === "true", title: button.title }));
    assert.deepEqual(
      await teacher.page.$eval(mark, (button) => {
        const cell = button.closest("td");
        const box = button.getBoundingClientRect();
        return { head: cell.closest("table").querySelectorAll("thead th")[cell.cellIndex].textContent, big: box.width >= 24 && box.height >= 24, filled: button.getAttribute("aria-pressed") };
      }),
      { head: "Teacher note", big: true, filled: "false" },
      "a mark of its own column, at least 24 × 24 px, empty without a note"
    );
    // A second teacher's view of the same sitting, in another tab.
    const second = await teacher.context.newPage();
    try {
      await second.goto(`${applicationUrl}/exam/sittings/${sitting.id}/live`, { waitUntil: "domcontentloaded" });
      await second.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
      await teacher.page.bringToFront();

      const before = await rows();
      const field = await openLiveNote(teacher.page, username);
      const handle = await teacher.page.$(field);
      assert.equal(await handle.evaluate((el) => document.activeElement === el), true, "the mark opens the field in a popover, with the focus in it");
      await teacher.page.keyboard.type("Looked at the neighbour's screen twice");
      await teacher.page.keyboard.press("Enter");
      await teacher.page.keyboard.type("check against Huber");
      // The student starts meanwhile: a writing row goes first, but not while the note is open.
      await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
      await teacher.page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "writing", { timeout: 10000 }, username);
      await teacher.page.evaluate(() => document.querySelector("sl-exam-live").sort());
      assert.deepEqual(await rows(), before, "the rows hold still while the note's popover is open");
      assert.deepEqual(
        await handle.evaluate((el) => [document.activeElement === el, el.value]),
        [true, "Looked at the neighbour's screen twice\ncheck against Huber"],
        "the field kept its focus and its text through the change"
      );
      // Escape closes the popover, saves, and puts the focus back on the mark.
      await teacher.page.keyboard.press("Escape");
      await teacher.page.waitForFunction((element) => element.classList.contains("is-saved"), { timeout: 10000 }, handle);
      assert.equal(await teacher.page.$eval(mark, (button) => document.activeElement === button), true, "the focus is back on the mark");
      assert.equal(await teacher.page.$(`${liveRow(username)} .sl-exam-live-note-popover`), null, "the popover is closed");
      assert.equal(await stored(), "Looked at the neighbour's screen twice\ncheck against Huber", "saved with its line break");
      // The mouse still rests on the mark, a button of the table, which holds the rows too: it leaves, as a teacher's does.
      await teacher.page.mouse.move(0, 0);
      await teacher.page.waitForFunction((u) => document.querySelector("sl-exam-live tbody tr[data-username]")?.dataset.username === u, { timeout: 12000, polling: 250 }, username);
      assert.deepEqual(await markShows(), { filled: true, title: "Looked at the neighbour's screen twice\ncheck against Huber" }, "the mark is filled and shows the note on mouse-over");
      const row = await teacher.page.$eval(liveRow(username), (tr) => ({ tone: tr.dataset.tone ?? null, flag: tr.dataset.flag ?? null, status: tr.dataset.status }));
      assert.deepEqual(row, { tone: null, flag: null, status: "writing" }, "the note changes neither colour, stripe nor status");

      // The other view takes it from the stream, without a reload; polled on an interval, since its tab is in the background.
      await second.waitForFunction(
        (s, text) => document.querySelector(s)?.title === text,
        { timeout: 10000, polling: 250 },
        mark,
        "Looked at the neighbour's screen twice\ncheck against Huber"
      );

      // A change from the other view does not overwrite a field being typed in; it shows once the field is left.
      await openLiveNote(teacher.page, username);
      await handle.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length));
      await teacher.page.keyboard.type(" (typing)");
      const other = await fetchAs(teacher, `/exam/api/tests/${written.id}/teacher-notes/${username}`, { method: "PUT", body: { text: "Second teacher's version" } });
      assert.deepEqual(other.json, { username, teacherNote: "Second teacher's version" });
      await second.waitForFunction((s) => document.querySelector(s)?.title === "Second teacher's version", { timeout: 10000, polling: 250 }, mark);
      assert.equal(await handle.evaluate((el) => el.value), "Looked at the neighbour's screen twice\ncheck against Huber (typing)", "not overwritten while typed in");
      // Its own text is not sent: the field is emptied of the typing and left.
      await handle.evaluate((el) => {
        el.value = "Looked at the neighbour's screen twice\ncheck against Huber";
        el.markSaved(el.value);
        el.blur();
      });
      await teacher.page.waitForFunction((element) => element.value === "Second teacher's version", { timeout: 5000 }, handle);
      assert.deepEqual(await markShows(), { filled: true, title: "Second teacher's version" }, "the mark follows");

      // Too long: refused with the reason, and the stored note stays.
      const again = await openLiveNote(teacher.page, username);
      await handle.evaluate((el) => {
        el.value = "x".repeat(4001);
        el.dispatchEvent(new Event("change"));
      });
      await teacher.page.waitForFunction((element) => element.classList.contains("is-refused"), { timeout: 10000 }, handle);
      assert.match(await refusalAt(teacher.page, again), /4000/, "the reason");
      assert.equal(await stored(), "Second teacher's version", "the stored note stays as it was");
    } finally {
      await second.close();
    }
  });

  test("a teacher note is shown to teachers only: never to the student, not on the view for the class, and apart from the cell note", async () => {
    await openLive("Live notes private");
    const username = student.username.toLowerCase();
    const marker = "TEACHER-ONLY-7731 copied from xxx";
    const cellMarker = "CELL-NOTE-4410";
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${written.id}/teacher-notes/${username}`, { method: "PUT", body: { text: marker } })).status, 200);
    const cell = await fetchAs(teacher, `/exam/api/courses/${course.id}/notes/test-${written.id}/${username}`, { method: "PUT", body: { text: cellMarker } });
    assert.equal(cell.status, 200, JSON.stringify(cell.json));

    // Written by a student, or without a session: refused, nothing written.
    const asStudent = await fetchAs(student, `/exam/api/tests/${written.id}/teacher-notes/${username}`, { method: "PUT", body: { text: "mine" } });
    assert.equal(asStudent.status, 403);
    const anonymous = await fetch(`${applicationUrl}/exam/api/tests/${written.id}/teacher-notes/${username}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "anyone" }),
      redirect: "manual",
    });
    assert.notEqual(anonymous.status, 200);
    const snapshot = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json;
    assert.equal(snapshot.participants.find((p) => p.username === username).teacherNote, marker, "nothing was written by either");
    assert.ok(!JSON.stringify(snapshot).includes(cellMarker), "the live view carries no cell note");

    // The student writes, submits and looks at their pages: no trace of the note.
    const raw = async (reference, options) => JSON.stringify((await fetchAs(student, reference, options)).json ?? "");
    const responses = [await raw("/exam/api/my/tests")];
    const writing = (await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" })).json;
    responses.push(JSON.stringify(writing), await raw(`/exam/api/tests/${written.id}/attempt`, { method: "POST" }));
    responses.push(await raw(`/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" }));
    responses.push(await raw(`/exam/api/tests/${written.id}/attempt`, { method: "POST" }), await raw("/exam/api/my/tests"), await raw("/exam/api/my/results"));
    for (const answer of responses) assert.ok(!answer.includes("TEACHER-ONLY") && !answer.includes("teacherNote"), `no note in ${answer.slice(0, 120)}`);
    assert.ok(responses.at(-1).includes(cellMarker), "the student's results show the cell note");
    await openPage(student.page, `/exam/my`, "sl-exam-my .sl-exam, sl-exam-test .sl-exam, .sl-exam");
    assert.ok(!(await student.page.evaluate(() => document.body.innerHTML)).includes("TEACHER-ONLY"), "no page of the student shows it");

    // The sheet shows only the cell note.
    const sheets = await Promise.all(["ws", "ss"].map(async (semester) => JSON.stringify((await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${semester}`)).json)));
    assert.ok(sheets.every((sheet) => !sheet.includes("TEACHER-ONLY")), "the sheet carries no teacher note");
    assert.ok(sheets.some((sheet) => sheet.includes(cellMarker)), "but its cell note");

    // The view for the class: no note in its snapshot, not even an empty one, and none on its page.
    const board = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live?screen=1`)).json;
    assert.ok(board.participants.every((p) => !("teacherNote" in p)), "the class's snapshot has no note key");
    const screen = await teacher.context.newPage();
    try {
      const asked = [];
      screen.on("request", (request) => asked.push(request.url()));
      await screen.goto(`${applicationUrl}/exam/sittings/${sitting.id}/screen`, { waitUntil: "domcontentloaded" });
      await screen.waitForSelector(".sl-exam-screen-label", { timeout: 20000 });
      assert.ok(!(await screen.evaluate(() => document.body.innerHTML)).includes("TEACHER-ONLY"));
      assert.equal(await screen.$("textarea"), null, "no note field");
      assert.ok(asked.filter((url) => url.includes(`/sittings/${sitting.id}/live`)).every((url) => url.endsWith("?screen=1")), "it asks only for the snapshot without notes");
    } finally {
      await screen.close();
    }
    await teacher.page.bringToFront();

    // White space removes the note.
    const emptied = await fetchAs(teacher, `/exam/api/tests/${written.id}/teacher-notes/${username}`, { method: "PUT", body: { text: " \n\t " } });
    assert.deepEqual(emptied.json, { username, teacherNote: null });
    const tooLong = await fetchAs(teacher, `/exam/api/tests/${written.id}/teacher-notes/${username}`, { method: "PUT", body: { text: "x".repeat(4001) } });
    assert.equal(tooLong.status, 400);
    assert.match(tooLong.json.error, /4000/);
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === username).teacherNote, null);
  });

  test("a teacher note stays after the sitting is over, can still be changed there, and shows in the make-up sitting", async () => {
    await openLive("Live notes make-up");
    const absentee = (await liveOrder(teacher.page)).find((u) => u !== student.username.toLowerCase());
    const mark = liveNoteMark(absentee);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${written.id}/teacher-notes/${absentee}`, { method: "PUT", body: { text: "Ill today" } })).status, 200);
    await teacher.page.waitForFunction((s) => document.querySelector(s)?.title === "Ill today", { timeout: 10000 }, mark);
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" })).status, 200);
    await teacher.page.reload({ waitUntil: "domcontentloaded" });
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live .sl-exam-live-badge")?.dataset.state === "over", { timeout: 20000 });
    const field = await openLiveNote(teacher.page, absentee);
    assert.deepEqual(await teacher.page.$eval(field, (el) => [el.value, el.disabled]), ["Ill today", false], "after the sitting: shown and open to change");
    await liveNote(teacher.page, absentee, ", make-up on Friday", { replace: false });
    assert.equal(await liveNoteShown(teacher.page, absentee), "Ill today, make-up on Friday");

    const makeup = await fetchAs(teacher, `/exam/api/tests/${written.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString() },
    });
    assert.equal(makeup.status, 200, JSON.stringify(makeup.json));
    await openPage(teacher.page, `/exam/sittings/${makeup.json.id}/live`, "#markdown-content");
    await teacher.page.waitForFunction((s) => document.querySelector(s)?.title === "Ill today, make-up on Friday", { timeout: 20000 }, mark);
  });

  test("a teacher who switches to the student view gets refused, and the view says why", async () => {
    await openLive("Live student view");
    // Switched in another tab, so the live view's page stays open.
    const other = await teacher.context.newPage();
    await other.goto(`${applicationUrl}${plainPage}`, { waitUntil: "domcontentloaded" });
    const elsewhere = { ...teacher, page: other };
    await setPreferences(elsewhere, { vt: 0 });
    try {
      // The next change of the sitting is checked against the session first.
      await fetchAs(student, `/exam/api/tests/${written.id}/attempt`, { method: "POST" });
      // Polled on an interval: the live view's tab is in the background now,
      // where the default requestAnimationFrame polling never runs again.
      await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "refused", { timeout: 10000, polling: 250 });
      assert.match(await teacher.page.$eval("sl-exam-live .sl-exam-live-state", (el) => el.textContent), /student view is active/);
      assert.equal(await teacher.page.$$eval("sl-exam-live tbody tr", (rows) => rows.length), 0, "nothing of the sitting is left on the page");
    } finally {
      await setPreferences(elsewhere, {});
      await other.close();
    }
  });
});

describe("the test page and the live view at a glance", () => {
  // test-page-and-live-view: a class of 22 seeded beside the instance, as the
  // screenshots show it, with an online test running now (5 submitted, 10
  // writing of whom 3 are flagged, 7 not started), one in each other state,
  // and tests on paper in each state.
  const names = [
    ["Lukas", "Aigner"], ["Anna", "Berger"], ["Sophie", "Bauer"], ["Maximilian", "Eder"], ["Leonie", "Fischer"], ["David", "Gruber"],
    ["Marie", "Haas"], ["Tobias", "Hofer"], ["Emma", "Huber"], ["Jonas", "Kainz"], ["Laura", "Lechner"], ["Felix", "Leitner"],
    ["Hannah", "Mayr"], ["Paul", "Moser"], ["Julia", "Pichler"], ["Simon", "Reiter"], ["Katharina", "Schwarz"], ["Elias", "Steiner"],
    ["Nina", "Wagner"], ["Alexander", "Wimmer-Hohenauer"], ["Mia", "Winkler"], ["Theo", "Zach"],
  ];
  const roster = names.map(([givenName, familyName]) => ({ username: `glance.${givenName}.${familyName}`.toLowerCase(), givenName, familyName }));
  const usernames = roster.map((entry) => entry.username);
  const minute = 60000;
  const iso = (ms) => new Date(ms).toISOString();
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36";
  // Submitted, writing (the first three flagged: away now, away before, no heartbeat) and not started.
  const submitted = usernames.slice(0, 5);
  const writers = usernames.slice(5, 15);
  const [awayNow, awayBefore, silent] = writers;
  const notStarted = usernames.slice(15);
  let teacher;
  let klass;
  let wmc;
  const tests = {};
  const sittings = {};

  before(async () => {
    teacher = await sharedSession("teacher");
    const { year, questions } = await examFixture(teacher);
    const questionIds = questions.map((question) => question.id);
    const { db } = openDatabase(run.databasePath);
    const update = (testId, username, sql, ...values) => db.prepare(`UPDATE attempt SET ${sql} WHERE test_id = ? AND username = ?`).run(...values, testId, username);
    try {
      klass = createClass(db, year.id, { name: "9XGLANCE", students: roster });
      enterTeacher(db, klass.id, teacher.username.toLowerCase());
      wmc = createCourse(db, klass.id, { subject: "WMC", language: "en", weights: { onlineTests: 20, manualTests: 30, shortTests: 10, presentations: 10, projects: 10, participation: 10, homework: 10 } });
      // Two courses without a test, for the list's one-line courses.
      createCourse(db, klass.id, { subject: "POS", language: "en" });
      createCourse(db, klass.id, { subject: "NVS", language: "en" });
      const nowMs = Date.now();
      const sitting = (testId, opensMs, closesMs, minutes) => {
        const made = createSitting(db, testId, { opensAt: iso(nowMs + 60 * minute), closesAt: iso(nowMs + 120 * minute), durationMinutes: minutes });
        db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(iso(opensMs), iso(closesMs), made.id);
        return made.id;
      };

      tests.draft = createTest(db, wmc.id, { name: "Glance draft", questionIds }).id;
      tests.planned = createTest(db, wmc.id, { name: "Glance planned", questionIds }).id;
      sittings.planned = sitting(tests.planned, nowMs + 2 * 86400000, nowMs + 2 * 86400000 + 60 * minute, 30);

      // Running now: opened 12 minutes ago. Its start window stays within today in Vienna, also when the run falls near
      // midnight: a window over two dates names both in the live view's head, which takes a second line from the rows.
      tests.live = createTest(db, wmc.id, { name: "Glance live", questionIds }).id;
      const { start: todayStarts, end: todayEnds } = viennaDayAround(nowMs);
      sittings.live = sitting(tests.live, Math.max(nowMs - 12 * minute, todayStarts), Math.min(nowMs + 110 * minute, todayEnds - 1000), 90);
      submitted.forEach((username, index) => {
        const started = startAttempt(db, username, tests.live, iso(nowMs - (11 - index * 0.3) * minute), { userAgent: chrome });
        submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(started.attemptId), iso(nowMs - (3 - index * 0.4) * minute));
      });
      writers.forEach((username, index) => startAttempt(db, username, tests.live, iso(nowMs - (10 - index * 0.5) * minute), { userAgent: chrome }));
      // A heartbeat ahead of the clock keeps the quiet writers from going silent while the checks run.
      for (const username of writers.filter((name) => name !== awayNow && name !== silent)) update(tests.live, username, "beat_at = ?", iso(nowMs + 30 * minute));
      update(tests.live, awayNow, "focus_count = 1, away_since = ?", iso(nowMs - 50000));
      update(tests.live, awayBefore, "focus_count = 2, focus_ms = 18000");

      // Written three days ago by 20 of the 22: a make-up for two.
      tests.written = createTest(db, wmc.id, { name: "Glance written", questionIds }).id;
      const writtenAt = nowMs - 3 * 86400000;
      sittings.written = sitting(tests.written, writtenAt, writtenAt + 60 * minute, 30);
      usernames.slice(0, 20).forEach((username, index) => {
        const started = startAttempt(db, username, tests.written, iso(writtenAt + (1 + index * 0.1) * minute), { userAgent: chrome });
        submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(started.attemptId), iso(writtenAt + (20 + index * 0.1) * minute));
      });
      tests.makeup = createTest(db, wmc.id, { name: "Glance make-up planned", questionIds }).id;
      sittings.makeupFirst = sitting(tests.makeup, writtenAt, writtenAt + 60 * minute, 30);
      usernames.slice(0, 21).forEach((username) => {
        const started = startAttempt(db, username, tests.makeup, iso(writtenAt + 2 * minute), { userAgent: chrome });
        submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(started.attemptId), iso(writtenAt + 25 * minute));
      });
      sitting(tests.makeup, nowMs + 86400000, nowMs + 86400000 + 60 * minute);

      // On paper: draft, planned, running (two absent) and written.
      const paper = (name) => createOfflineTest(db, wmc.id, { name, durationMinutes: 50, gradebookKind: "test" }).id;
      tests.paperDraft = paper("Glance paper draft");
      tests.paperPlanned = paper("Glance paper planned");
      sittings.paperPlanned = createSitting(db, tests.paperPlanned, { opensAt: iso(nowMs + 86400000) }).id;
      tests.paperRunning = paper("Glance paper running");
      sittings.paperRunning = createSitting(db, tests.paperRunning, { opensAt: iso(nowMs + 30 * minute) }).id;
      startSitting(db, sittings.paperRunning);
      for (const username of usernames) setAttendance(db, sittings.paperRunning, username, { present: usernames.indexOf(username) < 20 });
      tests.paperWritten = paper("Glance paper written");
      sittings.paperWritten = createSitting(db, tests.paperWritten, { opensAt: iso(nowMs + 30 * minute) }).id;
      // Started an hour ago for 50 minutes: over.
      startSitting(db, sittings.paperWritten, iso(nowMs - 60 * minute));
    } finally {
      db.close();
    }
  });

  /** Runs `work` at a viewport, and puts the page's viewport back afterwards. */
  async function at(viewport, work) {
    const page = teacher.page;
    const before = page.viewport();
    await page.setViewport(viewport);
    try {
      return await work(page);
    } finally {
      await page.setViewport(before);
    }
  }

  /** The first and the first-after-last millisecond of the Vienna day that holds `ms`. */
  function viennaDayAround(ms) {
    const date = (at) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna" }).format(at);
    const today = date(ms);
    // Vienna is one or two hours ahead of UTC: walk from a little before UTC midnight to the hour the date turns.
    const turn = (day) => {
      let at = Date.parse(`${day}T00:00:00Z`) - 3 * 3600000;
      while (date(at) !== day) at += 60000;
      return at;
    };
    const tomorrow = new Date(Date.parse(`${today}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
    return { start: turn(today), end: turn(tomorrow) };
  }

  async function openLiveView(page) {
    await openPage(page, `/exam/sittings/${sittings.live}/live`, "#markdown-content");
    await page.waitForFunction((count) => document.querySelectorAll("sl-exam-live tbody tr[data-username]").length === count, { timeout: 20000 }, usernames.length);
    await page.waitForFunction(() => document.querySelector('sl-exam-live .sl-exam-live-filter[data-filter="flagged"]')?.textContent === "Flagged 3", { timeout: 10000 });
  }

  test("a test's head marks its state - draft, planned, running and written, online and on paper - each in its tone", async () => {
    const page = teacher.page;
    const marks = {};
    for (const key of ["draft", "planned", "live", "written", "paperDraft", "paperPlanned", "paperRunning", "paperWritten"]) {
      await openPage(page, `/exam/tests/${tests[key]}`, "#markdown-content h1 .sl-exam-state");
      marks[key] = await page.$eval("#markdown-content h1 .sl-exam-state", (mark) => [mark.dataset.state, mark.dataset.tone, mark.textContent]);
    }
    assert.deepEqual(marks, {
      draft: ["draft", marks.draft[1], "draft"],
      planned: ["planned", marks.planned[1], "planned"],
      live: ["running", "bad", "running"],
      written: ["written", "good", "written"],
      paperDraft: ["draft", marks.paperDraft[1], "draft"],
      paperPlanned: ["planned", marks.paperPlanned[1], "planned"],
      paperRunning: ["running", "bad", "running"],
      paperWritten: ["written", "good", "written"],
    });
    for (const key of ["draft", "planned", "paperDraft", "paperPlanned"]) assert.ok(!["bad", "good"].includes(marks[key][1]), `${key} is neither running nor written in its tone: ${marks[key][1]}`);
  });

  test("the test page renames a test from its menu without a reload, and holds no name field and no bracketed note", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${tests.draft}`, ".sl-exam-test-actions");
    assert.deepEqual(
      await page.evaluate(() => ({
        nameField: document.querySelectorAll('#markdown-content input[name="name"]').length,
        notes: document.querySelectorAll(".sl-exam-record-head p.sl-exam-quiet:not(.sl-exam-test-head)").length,
        explained: [".sl-exam-test-preview", ".sl-exam-test-solution"].map((selector) => document.querySelector(selector)?.title.length > 20),
      })),
      { nameField: 0, notes: 0, explained: [true, true] },
      "Preview and Solution carry their notes as tooltips"
    );
    await page.evaluate(() => (window.slStayed = true));
    await renameTest(page, "Glance draft, renamed");
    assert.match(await page.$eval("#markdown-content h1", (heading) => heading.textContent), /Glance draft, renamed/);
    assert.equal(await page.evaluate(() => window.slStayed === true), true, "no reload");
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${tests.draft}`)).json.name, "Glance draft, renamed");
  });

  test("the sittings table names when, duration, who, state and actions, and a written test offers its make-up in a row of its own", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${tests.written}`, ".sl-exam-test-sittings");
    const table = await page.evaluate(() => ({
      head: [...document.querySelectorAll(".sl-exam-test-sittings thead th")].map((th) => th.textContent),
      rows: [...document.querySelectorAll(".sl-exam-test-sittings tbody tr[data-sitting]")].map((tr) => [tr.dataset.state, tr.querySelector(".sl-exam-sitting-state").textContent]),
      makeup: document.querySelector(".sl-exam-sitting-makeup-row")?.textContent ?? null,
    }));
    assert.deepEqual(table.head, ["When", "Duration", "Who", "State", "Actions"]);
    assert.equal(table.rows.length, 1);
    assert.equal(table.rows[0][0], "over");
    assert.match(table.rows[0][1], /20 submitted$/);
    assert.match(table.makeup, /^Make-up for 2 students\b/);
    for (const [, familyName] of names.slice(20)) assert.ok(table.makeup.includes(familyName), `${familyName} is named in the make-up row: ${table.makeup}`);
    // Plan make-up opens the sitting form below the table.
    await click(page, ".sl-exam-sitting-plan-makeup");
    await page.waitForSelector(".sl-exam-sitting-form form", { visible: true, timeout: 10000 });

    // Once a make-up is planned, the row is gone.
    await openPage(page, `/exam/tests/${tests.makeup}`, ".sl-exam-test-sittings");
    assert.equal(await page.$(".sl-exam-sitting-makeup-row"), null, "a planned make-up takes the row away");
  });

  test("the sittings table of a test on paper names the absent and offers Start for a planned sitting", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${tests.paperRunning}`, ".sl-exam-test-sittings");
    const who = await page.$eval(`.sl-exam-test-sittings tr[data-sitting="${sittings.paperRunning}"] .sl-exam-sitting-who`, (cell) => cell.textContent);
    assert.match(who, /Absent:/);
    for (const [, familyName] of names.slice(20)) assert.ok(who.includes(familyName), `${familyName} is named absent: ${who}`);
    await openPage(page, `/exam/tests/${tests.paperPlanned}`, ".sl-exam-test-sittings");
    assert.ok(await page.$(`.sl-exam-test-sittings tr[data-sitting="${sittings.paperPlanned}"] .sl-exam-sitting-start`), "Start in the planned sitting's row");
  });

  test("at 1440×900 with the sidebar folded the live view of 22 shows at least 15 participants, one line each, the flagged on top", async () => {
    await at({ width: 1440, height: 900 }, async (page) => {
      await openLiveView(page);
      const view = await page.evaluate(() => {
        const table = document.querySelector("sl-exam-live .sl-exam-live-table");
        const headBottom = table.tHead.getBoundingClientRect().bottom;
        const rows = [...table.querySelectorAll("tbody tr[data-username]")];
        return {
          folded: document.querySelector("#wrapper")?.classList.contains("sl-sidebar-folded") === true,
          visible: rows.filter((tr) => { const box = tr.getBoundingClientRect(); return box.top >= headBottom - 1 && box.bottom <= innerHeight + 1; }).length,
          tallest: Math.max(...rows.map((tr) => tr.getBoundingClientRect().height)),
          line: parseFloat(getComputedStyle(table.querySelector("tbody td")).lineHeight),
        };
      });
      assert.equal(view.folded, true, "the sidebar is folded");
      assert.ok(view.visible >= 15, `${view.visible} participants without scrolling`);
      assert.ok(view.tallest < 2 * view.line, `one line per participant: ${view.tallest} px against a line of ${view.line} px`);
      const order = await liveOrder(page);
      assert.deepEqual(order.slice(0, 3), [awayNow, awayBefore, silent], "away now, then the lower share, then the silent writer");
      assert.deepEqual(new Set(order.slice(3, 10)), new Set(writers.slice(3)), "then the other writers");
      const waiting = order.slice(10, 17);
      assert.deepEqual(new Set(waiting), new Set(notStarted), "then the not started");
      const family = (username) => names[usernames.indexOf(username)][1];
      assert.deepEqual(waiting.map(family), waiting.map(family).sort((a, b) => a.localeCompare(b)), "by name");
      assert.deepEqual(new Set(order.slice(17)), new Set(submitted), "then the submitted");
    });
  });

  test("the sign column holds one mark with +n and a tooltip of every sign, and Details shows the figures and the full browser string", async () => {
    await at({ width: 1440, height: 900 }, async (page) => {
      await openLiveView(page);
      const sign = await page.$eval(`${liveRow(awayNow)} .sl-exam-live-sign`, (cell) => ({ mark: cell.querySelector(".sl-exam-live-sign-mark").textContent, more: cell.querySelector(".sl-exam-live-sign-more")?.textContent ?? null, title: cell.title, height: cell.getBoundingClientRect().height }));
      assert.equal(sign.more, "+1", `the second sign as +1: ${JSON.stringify(sign)}`);
      assert.ok(sign.title.split("\n").filter(Boolean).length >= 2, `the tooltip lists both signs: ${sign.title}`);
      const details = await liveDetails(page, awayBefore);
      const text = await page.$eval(details, (row) => row.textContent);
      assert.match(text, /left 2×, 18 s/);
      assert.ok(text.includes(chrome), "the full browser string");
      await closeLiveDetails(page, awayBefore);
      assert.equal(await page.$(details), null, "and closes again");
    });
  });

  test("the chips filter the live view: Flagged shows only the three, with 3 of 22 shown", async () => {
    await at({ width: 1440, height: 900 }, async (page) => {
      await openLiveView(page);
      assert.deepEqual(
        (await liveFilters(page)).map((chip) => [chip.label, chip.pressed]),
        [["All 22", true], ["Flagged 3", false], ["Writing 10", false], ["Not started 7", false], ["Submitted 5", false]]
      );
      await chooseLiveFilter(page, "flagged");
      const shown = await page.evaluate(() => ({
        rows: [...document.querySelectorAll("sl-exam-live tbody tr[data-username]")].filter((tr) => !tr.hidden).map((tr) => tr.dataset.username),
        count: document.querySelector("sl-exam-live .sl-exam-live-shown").textContent,
      }));
      assert.deepEqual(shown, { rows: [awayNow, awayBefore, silent], count: "3 of 22 shown" });
      await chooseLiveFilter(page, "all");
      assert.equal(await page.$eval("sl-exam-live .sl-exam-live-shown", (el) => el.textContent), "", "nothing to say while all are shown");
    });
  });

  test("the live view's legend waits behind its help button and stays open, and the header stays below the bar on scrolling", async () => {
    await at({ width: 1440, height: 900 }, async (page) => {
      await openLiveView(page);
      const legend = () => page.$eval("sl-exam-live .sl-exam-live-legend", (el) => el.offsetParent !== null);
      // An earlier check may have left it open in this browser.
      if (await legend()) await click(page, 'sl-exam-live .sl-exam-help[data-help="live-legend"]');
      await openLiveView(page);
      assert.equal(await legend(), false, "the legend is folded");
      await click(page, 'sl-exam-live .sl-exam-help[data-help="live-legend"]');
      assert.equal(await legend(), true);
      await openLiveView(page);
      assert.equal(await legend(), true, "remembered");
      await click(page, 'sl-exam-live .sl-exam-help[data-help="live-legend"]');
      assert.equal(await legend(), false);
      // A lower window, so the table's header has the bar to reach.
      await page.setViewport({ width: 1440, height: 600 });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForFunction(() => document.querySelector("sl-exam-live .sl-exam-live-table").getBoundingClientRect().top < 0, { timeout: 5000 });
      const head = await page.evaluate(() => ({
        top: document.querySelector("sl-exam-live .sl-exam-live-table thead th").getBoundingClientRect().top,
        bar: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sl-exam-bar-bottom")) || 0,
      }));
      assert.ok(Math.abs(head.top - head.bar) <= 2, `the header sticks below the bar: ${JSON.stringify(head)}`);
    });
  });

  test("at 390 px the live view's first screen shows cards, the flagged first", async () => {
    await at({ width: 390, height: 844 }, async (page) => {
      await openLiveView(page);
      const view = await page.evaluate(() => {
        const rows = [...document.querySelectorAll("sl-exam-live tbody tr[data-username]")];
        return {
          thead: getComputedStyle(document.querySelector("sl-exam-live .sl-exam-live-table thead")).display,
          display: getComputedStyle(rows[0]).display,
          onScreen: rows.filter((tr) => tr.getBoundingClientRect().top < innerHeight).map((tr) => tr.dataset.username),
          wide: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      assert.deepEqual([view.thead, view.display, view.wide], ["none", "grid", true], "cards, no header, nothing sideways");
      assert.ok(view.onScreen.length >= 1 && view.onScreen[0] === awayNow, `a card on the first screen, the flagged first: ${view.onScreen}`);
    });
  });

  test("the list of a class's tests is called Exams, shows a course without a test in one line, and the project form asks for the project's name", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests?class=${klass.id}`, ".sl-exam-tests");
    const list = await page.evaluate(() => ({
      heading: document.querySelector("#markdown-content h1").textContent,
      tab: document.querySelector('.sl-exam-bar .sl-exam-bar-page[data-page="tests"]')?.textContent ?? null,
      empty: [...document.querySelectorAll(".sl-exam-tests-course.is-empty")].map((section) => {
        const line = section.querySelector(".sl-exam-tests-course-empty");
        const middle = (el) => { const box = el.getBoundingClientRect(); return (box.top + box.bottom) / 2; };
        return [line.querySelector(".sl-exam-tests-course-name").textContent, /no test yet/i.test(line.textContent), Math.abs(middle(line.querySelector(".sl-exam-tests-course-name")) - middle(line.querySelector("button, a.sl-exam-action")))];
      }),
    }));
    assert.match(list.heading, /^Exams/);
    assert.equal(list.tab, "Exams");
    assert.equal(list.empty.length, 2, JSON.stringify(list.empty));
    for (const [name, said, offset] of list.empty) {
      assert.ok(said, `${name} says it has no test yet`);
      assert.ok(offset <= 4, `${name} and its New test stand in one line: ${offset} px apart`);
    }
    await click(page, `.sl-exam-tests-course[data-course="${wmc.id}"] .sl-exam-tests-new-project`);
    const label = await page.waitForSelector(".sl-exam-project-form label, form label", { visible: true, timeout: 10000 });
    assert.match(await label.evaluate((el) => el.textContent), /Name of the project/);
  });
});

describe("Matura candidates", () => {
  const other = "mc-other-student";
  let student;
  let teacher;
  let username;
  let klass;
  let course;
  let otherCourse;
  let written;
  let sitting;
  let demoClass;

  /** Grants or withdraws the course's role through the API. */
  const setHeld = (session, held, who = username, target = course) =>
    fetchAs(session, `/exam/api/courses/${target.id}/participants/${encodeURIComponent(who)}`, { method: "PUT", body: { held } });

  /** The course's sheet through the API, once the directory holds the realm. */
  async function readySheet(target = course) {
    const deadline = Date.now() + 90000;
    for (;;) {
      const answer = await fetchAs(teacher, `/exam/api/courses/${target.id}/gradebook?semester=ws`);
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      assert.notEqual(answer.json.participants.state, "unavailable", "the instance has no directory-service credentials (DIRECTORY_SERVICE_CLIENT_ID/_SECRET in .env)");
      if (answer.json.participants.state === "ready") return answer.json;
      assert.ok(Date.now() < deadline, "the directory should be loaded within 90 s");
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  const sheetRow = async (target = course) => (await readySheet(target)).students.find((row) => row.username === username);

  /** The sheet's name cell and toggle of the shared student, as the page shows them. */
  const sheetName = () =>
    teacher.page.evaluate((who) => {
      const row = document.querySelector(`.sl-exam-sheet tr[data-student="${who}"]`);
      const toggle = row?.querySelector("button.sl-exam-participant-toggle");
      const cell = row?.querySelector("td");
      return {
        highlighted: cell?.classList.contains("sl-exam-participant") ?? null,
        label: cell?.textContent ?? null,
        pressed: toggle?.getAttribute("aria-pressed") ?? null,
        background: cell ? getComputedStyle(cell).backgroundColor : null,
      };
    }, username);

  async function openSheet(target = course) {
    await openPage(teacher.page, `/exam/courses/${target.id}/gradebook?semester=ws`, ".sl-exam-sheet");
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    username = student.username.toLowerCase();
    const { year, questions } = await examFixture(teacher);
    const created = await createClassFor(teacher, year.id, { name: "5XMC", students: [username, other] });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    klass = created.json;
    course = (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject: "MC", language: "de" } })).json;
    otherCourse = (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject: "MX", language: "de" } })).json;
    written = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "MC candidates", questionIds: questions.map((q) => q.id) } })).json;
    // Tomorrow, so no student's open tests change; the live view opens before a sitting does.
    const opensAt = new Date(Date.now() + 24 * 3600000);
    sitting = (
      await fetchAs(teacher, `/exam/api/tests/${written.id}/sittings`, {
        method: "POST",
        body: { opensAt: opensAt.toISOString(), closesAt: new Date(opensAt.getTime() + 3600000).toISOString(), durationMinutes: 15, participants: [username] },
      })
    ).json;
    await readySheet();
    // A run that ended early may have left the role granted: start from none.
    assert.equal((await setHeld(teacher, false)).status, 200);
    const classes = (await fetchAs(teacher, "/exam/api/directory/classes")).json.classes;
    for (const name of classes) {
      const answer = await fetchAs(teacher, `/exam/api/directory/classes/${name}`);
      if (answer.json.candidates.some((candidate) => candidate.username === username)) {
        demoClass = name;
        break;
      }
    }
  });

  // Every mapping this suite granted is withdrawn, and what it created in the run's database goes.
  after(async () => {
    if (!teacher) return;
    if (course) await setHeld(teacher, false);
    if (otherCourse) await setHeld(teacher, false, username, otherCourse);
    if (written) await fetchAs(teacher, `/exam/api/tests/${written.id}`, { method: "DELETE" });
    for (const target of [course, otherCourse]) if (target) await fetchAs(teacher, `/exam/api/courses/${target.id}`, { method: "DELETE" });
    if (klass) await deleteClassAsAdmin(klass.id);
  });

  test("the role's name comes from the subject, and nobody holds it to begin with", async () => {
    const sheet = await readySheet();
    assert.equal(sheet.participants.role, "examparticipant-mc-de");
    assert.ok(sheet.students.every((row) => row.examParticipant !== true), "no candidate yet");
  });

  test("a teacher marks a candidate in the sheet: the toggle is pressed and the name highlighted, at once and after a reload", async () => {
    await openSheet();
    assert.deepEqual(
      { highlighted: (await sheetName()).highlighted, pressed: (await sheetName()).pressed },
      { highlighted: false, pressed: "false" }
    );
    const plain = (await sheetName()).background;
    const answered = teacher.page.waitForResponse((response) => response.url().includes(`/participants/${username}`) && response.request().method() === "PUT", { timeout: 30000 });
    await click(teacher.page, `.sl-exam-sheet tr[data-student="${username}"] button.sl-exam-participant-toggle`);
    const response = await answered;
    assert.equal(response.status(), 200, await response.text());
    await teacher.page.waitForFunction((who) => document.querySelector(`.sl-exam-sheet tr[data-student="${who}"] button.sl-exam-participant-toggle`)?.getAttribute("aria-pressed") === "true", { timeout: 10000 }, username);
    const marked = await sheetName();
    assert.equal(marked.highlighted, true, "the name cell is highlighted at once");
    assert.notEqual(marked.background, plain, "in a colour of its own");
    assert.match(marked.label, /Matura/, "and says so to a screen reader");
    assert.equal((await sheetRow()).examParticipant, true, "the sheet's answer marks them");

    await openSheet();
    assert.deepEqual({ highlighted: (await sheetName()).highlighted, pressed: (await sheetName()).pressed }, { highlighted: true, pressed: "true" }, "after a reload too");
    const otherRow = await teacher.page.$eval(`.sl-exam-sheet tr[data-student="${other}"] td`, (cell) => cell.classList.contains("sl-exam-participant"));
    assert.equal(otherRow, false, "nobody else is highlighted");
  });

  test("the candidate stands out on the student pages, in the test's participants, in the live view and on the roster - not in another subject", async () => {
    const record = (await fetchAs(teacher, `/exam/api/courses/${course.id}/students/${username}`)).json;
    assert.equal(record.student.examParticipant, true);
    const neighbour = (await fetchAs(teacher, `/exam/api/courses/${course.id}/students/${other}`)).json;
    assert.equal([neighbour.previous, neighbour.next].find((entry) => entry?.username === username)?.examParticipant, true, "the link to them from a neighbour too");
    await openPage(teacher.page, `/exam/courses/${course.id}/students/${other}`, ".sl-exam-student-neighbours a");
    assert.equal(await teacher.page.$$eval(".sl-exam-student-neighbours a .sl-exam-participant", (marks) => marks.length), 1, "the neighbour link's name is coloured");

    await openPage(teacher.page, `/exam/tests/${written.id}`, `[data-sitting="${sitting.id}"]`);
    assert.equal(await teacher.page.$$eval(`[data-sitting="${sitting.id}"] .sl-exam-participant`, (marks) => marks.length), 1, "the sitting's participants mark them");

    const snapshot = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json;
    assert.equal(snapshot.participants.find((p) => p.username === username)?.examParticipant, true);
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, `sl-exam-live tr[data-username="${username}"]`);
    assert.equal(await teacher.page.$eval(`sl-exam-live tr[data-username="${username}"] td`, (cell) => cell.classList.contains("sl-exam-participant")), true, "the live view's name cell");

    const roster = (await fetchAs(teacher, `/exam/api/classes/${klass.id}`)).json.roster;
    assert.deepEqual(roster.find((entry) => entry.username === username).examParticipantIn, ["mc"], "the roster names the subject, and only that one");
    await openPage(teacher.page, `/exam/classes/${klass.id}`, ".sl-exam-roster td.sl-exam-participant");
    assert.match(await teacher.page.$eval(".sl-exam-roster td.sl-exam-participant", (cell) => cell.title), /MC/, "with the subject on hover");

    assert.notEqual((await sheetRow(otherCourse)).examParticipant, true, "another subject of the same class does not mark them");
  });

  test("withdrawing takes the role away and leaves the student's other roles as they were", async () => {
    await openSheet();
    const answered = teacher.page.waitForResponse((response) => response.url().includes(`/participants/${username}`) && response.request().method() === "PUT", { timeout: 30000 });
    await click(teacher.page, `.sl-exam-sheet tr[data-student="${username}"] button.sl-exam-participant-toggle`);
    assert.equal((await answered).status(), 200);
    await teacher.page.waitForFunction((who) => document.querySelector(`.sl-exam-sheet tr[data-student="${who}"] button.sl-exam-participant-toggle`)?.getAttribute("aria-pressed") === "false", { timeout: 10000 }, username);
    assert.equal((await sheetName()).highlighted, false);
    assert.notEqual((await sheetRow()).examParticipant, true, "the answer no longer marks them");
    if (demoClass) {
      const still = (await fetchAs(teacher, `/exam/api/directory/classes/${demoClass}`)).json.candidates.some((candidate) => candidate.username === username);
      assert.ok(still, `the student is still a member of ${demoClass}`);
    }
  });

  test("no student, no teacher in student view and no username off the roster gets the role", async () => {
    assert.equal((await setHeld(student, true)).status, 403, "a student is refused");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.equal((await setHeld(teacher, true)).status, 403, "a teacher in student view is refused");
    } finally {
      await setPreferences(teacher, {});
    }
    const stranger = await setHeld(teacher, true, "nobody-on-this-roster");
    assert.equal(stranger.status, 400, JSON.stringify(stranger.json));
    assert.equal((await setHeld(teacher, "yes")).status, 400, "held is true or false");
    assert.notEqual((await sheetRow()).examParticipant, true, "nothing changed");
  });

  test("below the fifth year nobody is a candidate: no toggle, and a grant is refused", async () => {
    const year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    const lower = (await createClassFor(teacher, year.id, { name: "4XMC", students: [username, other] })).json;
    try {
      const lowerCourse = (await fetchAs(teacher, `/exam/api/classes/${lower.id}/courses`, { method: "POST", body: { subject: "MC", language: "de" } })).json;
      try {
        const sheet = (await fetchAs(teacher, `/exam/api/courses/${lowerCourse.id}/gradebook?semester=ws`)).json;
        assert.equal(sheet.participants.state, "notMaturaClass");
        const refused = await setHeld(teacher, true, username, lowerCourse);
        assert.equal(refused.status, 409, JSON.stringify(refused.json));
        assert.match(refused.json.error, /fifth-year|5\. Klasse/);
        await openSheet(lowerCourse);
        assert.equal(await teacher.page.$$eval(".sl-exam-participant-toggle", (toggles) => toggles.length), 0, "the sheet has no Matura toggle");
      } finally {
        await fetchAs(teacher, `/exam/api/courses/${lowerCourse.id}`, { method: "DELETE" });
      }
    } finally {
      await deleteClassAsAdmin(lower.id);
    }
  });
});

describe("offline tests and their handouts", () => {
  const other = "of-other-student";
  const handoutA = "test-exam-handout.md";
  const handoutB = "test-exam-handout-b.md";
  const image = "/md/assets/handout/test-handout-diagram.png";
  const starter = "/md/assets/handout/test-handout-starter.zip";
  const imageB = "/md/assets/handout/test-handout-b.png";
  let student;
  let teacher;
  let course;
  let offline;
  let sitting;

  /** Whether a path is served to `session` as itself, rather than landing where a path with nothing behind it lands. */
  async function served(session, reference) {
    const answer = await fetchAs(session, reference);
    return answer.status === 200 && answer.servedFrom === reference.split("?")[0];
  }

  /** The text of the participant's handout page as the student's browser shows it, or null when refused. */
  async function handoutText(session = student) {
    const reference = `/exam/my/sittings/${sitting.id}/handout`;
    if (!(await served(session, reference))) return null;
    await openPage(session.page, `${reference}`, ".sl-exam-handout");
    return session.page.$eval(".sl-exam-handout", (div) => div.textContent);
  }

  /** Marks the shared student present or absent, and in a group, through the API. */
  async function attendance(body, username = student.username.toLowerCase()) {
    const answer = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/participants/${username}`, { method: "PUT", body });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    return answer.json;
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    let year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    if (!year) {
      year = (
        await fetchAs(teacher, "/exam/api/years", {
          method: "POST",
          body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" },
        })
      ).json;
    }
    // A running attempt is resumed at once on /exam/my, in front of the list of
    // open tests these checks look at: whatever an earlier suite left the
    // shared student writing is submitted first.
    for (const entry of (await fetchAs(student, "/exam/api/my/tests")).json?.tests ?? []) {
      if (entry.attempt) await fetchAs(student, `/exam/api/attempts/${entry.attempt.attemptId}/submit`, { method: "POST" });
    }
    const klass = await createClassFor(teacher, year.id, { name: "9XOF", students: [student.username, other] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
  });

  test("a teacher creates an offline test with two handouts; its page shows them with preview and solution, and the gradebook its column", async () => {
    const answer = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test", handoutA, handoutB },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    offline = answer.json;
    assert.deepEqual(offline.handouts.map((h) => [h.group, h.path, h.resolves, h.hasSolution]), [["A", handoutA, true, true], ["B", handoutB, true, false]]);

    const page = teacher.page;
    await openPage(page, `/exam/tests/${offline.id}`, ".sl-exam-test-offline .sl-exam-test-handouts");
    const shown = await page.evaluate(() => ({
      paths: [...document.querySelectorAll(".sl-exam-handouts li")].map((li) => [li.dataset.group, li.querySelector("code").textContent, li.querySelector("code").classList.contains("is-broken")]),
      previews: [...document.querySelectorAll(".sl-exam-handout-preview")].map((a) => a.getAttribute("href")),
      solutions: [...document.querySelectorAll(".sl-exam-handout-solution")].map((a) => a.getAttribute("href")),
      questions: Boolean(document.querySelector(".sl-exam-test-questions")),
    }));
    assert.deepEqual(shown.paths, [["A", handoutA, false], ["B", handoutB, false]]);
    assert.deepEqual(shown.previews, [`/exam/tests/${offline.id}/handouts/A/preview`, `/exam/tests/${offline.id}/handouts/B/preview`]);
    assert.deepEqual(shown.solutions, [`/exam/tests/${offline.id}/handouts/A/solution`], "a solution only for the handout with exam or answer blocks");
    assert.equal(shown.questions, false, "no questions");

    // Its column is there from the start, so the page offers its evaluation (`test-evaluation`).
    assert.equal(typeof (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json.column, "number");
    await click(page, ".sl-exam-test-actions .sl-exam-test-evaluation");
    await page.waitForSelector("dialog.sl-exam-evaluation[open][data-ready]", { timeout: 10000 });
    const evaluation = await page.$eval("dialog.sl-exam-evaluation[open]", (dialog) => ({
      title: dialog.querySelector(".sl-exam-dialog-title").textContent,
      results: dialog.querySelector('dd[data-summary="results"]').textContent,
      averages: dialog.querySelectorAll('dd[data-summary^="average"]').length,
    }));
    assert.deepEqual(evaluation, { title: "Evaluation: POS Langtest 1", results: "0", averages: 0 }, "no result yet, so no averages");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 });

    const list = (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests;
    assert.deepEqual(list.map((t) => [t.name, t.kind]), [["POS Langtest 1", "offline"]]);
    const sheet = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    assert.ok(JSON.stringify(sheet).includes(`"testId":${offline.id}`), "the test's column links to the test");
  });

  test("the picker lists the corpus, narrows by file name in any case, and warns about a file the class can read", async () => {
    const files = (await fetchAs(teacher, `/exam/api/courses/${course.id}/handout-files`)).json.files;
    const byPath = Object.fromEntries(files.map((file) => [file.path, file]));
    assert.equal(byPath[handoutA].classReadable, false);
    assert.equal(byPath[handoutB].classReadable, false, "a directive right after the frontmatter is read");
    assert.equal(byPath["test-md-file.md"].classReadable, true, "a file without a directive is readable by the class");
    assert.equal((await fetchAs(student, `/exam/api/courses/${course.id}/handout-files`)).status, 403);

    const page = teacher.page;
    await openPage(page, `/exam/tests/${offline.id}`, ".sl-exam-handout-change");
    await click(page, `.sl-exam-handouts li[data-group="B"] .sl-exam-handout-change`);
    await page.waitForSelector("dialog[open] .sl-exam-picker-choose", { timeout: 10000 });
    await page.type("dialog[open] .sl-exam-picker-search", "EXAM-HANDOUT");
    const narrowed = await page.$$eval("dialog[open] .sl-exam-picker-choose", (buttons) => buttons.map((b) => b.dataset.path).sort());
    assert.deepEqual(narrowed, [handoutB, handoutA].sort(), "the search ignores the letter case");
    // Choosing saves and draws the page anew; the next click waits for the new button.
    await page.$eval(`.sl-exam-handouts li[data-group="B"] .sl-exam-handout-change`, (button) => (button.dataset.stale = "1"));
    await click(page, `dialog[open] .sl-exam-picker-choose[data-path="${handoutB}"]`);
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 10000 });
    await page.waitForSelector(`.sl-exam-handouts li[data-group="B"] .sl-exam-handout-change:not([data-stale])`, { timeout: 10000 });
    await click(page, `.sl-exam-handouts li[data-group="B"] .sl-exam-handout-change`);
    await page.waitForSelector("dialog[open] .sl-exam-picker-choose", { timeout: 10000 });
    await page.type("dialog[open] .sl-exam-picker-search", "test-md-file");
    await click(page, `dialog[open] .sl-exam-picker-choose[data-path="test-md-file.md"]`);
    await page.waitForFunction(() => document.querySelector("dialog[open] .sl-exam-picker-warning")?.textContent.length > 0, { timeout: 5000 });
    assert.ok(await page.$("dialog[open]"), "a file the class can read asks a second time");
    assert.ok(await page.$('dialog[open] .sl-exam-picker-choose[data-path="test-md-file.md"] + .sl-exam-picker-readable'), "the readable note stays beside the file");
    // Kind tags (corpus-picker): searching for a kind finds its files, each with its tag and the label without the suffix.
    await page.$eval("dialog[open] .sl-exam-picker-search", (field) => {
      field.value = "(pres)";
      field.dispatchEvent(new Event("input"));
    });
    const basics = "navigation-tests/(02) Second/(01) Basics (PRES).md";
    const row = await page.$eval(`dialog[open] .sl-exam-picker-choose[data-path="${basics}"]`, (button) => ({ kind: button.querySelector(".sl-exam-kind")?.dataset.kind, label: button.querySelector(".sl-exam-picker-label")?.textContent }));
    assert.deepEqual(row, { kind: "PRES", label: "(01) Basics" });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 });
    const test = (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json;
    assert.deepEqual(test.handouts.map((h) => h.path), [handoutA, handoutB], "nothing changed");
  });

  test("a planned sitting is not open at its time; groups are assigned in the attendance table and kept", async () => {
    const planned = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() - 5 * 60000).toISOString() } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    sitting = planned.json;
    assert.equal(sitting.state, "scheduled", "its planned time has passed, nobody pressed start");
    assert.ok(!(await fetchAs(student, "/exam/api/my/tests")).json.tests.some((t) => t.sittingId === sitting.id));
    assert.equal(await handoutText(), null, "no handout before the start");

    const page = teacher.page;
    await openPage(page, `/exam/sittings/${sitting.id}/live`, `.sl-exam-attendance-table tr[data-username="${other}"] .sl-exam-attendance-group[data-group="B"]`);
    const rows = () => page.$$eval(".sl-exam-attendance-table tbody tr", (trs) => trs.map((tr) => [tr.dataset.username, tr.dataset.present, tr.dataset.group]));
    assert.ok((await rows()).every(([, present, group]) => present === "1" && group === "A"), "everyone starts present in group A");
    await click(page, `.sl-exam-attendance-table tr[data-username="${other}"] .sl-exam-attendance-group[data-group="B"]`);
    await page.waitForSelector(`.sl-exam-attendance-table tr[data-username="${other}"][data-group="B"]`, { timeout: 10000 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(`.sl-exam-attendance-table tr[data-username="${other}"][data-group="B"]`, { timeout: 20000 });
    assert.ok(await page.$(".sl-exam-live-start:not([hidden])"), "the start button is offered");
  });

  test("the attendance table holds the teacher's note, and presence leaves it as it was", async () => {
    const page = teacher.page;
    const row = `.sl-exam-attendance-table tr[data-username="${other}"]`;
    const field = `${row} textarea.sl-exam-live-note`;
    await page.waitForSelector(field, { timeout: 20000 });
    assert.equal(await page.$eval(field, (td) => td.closest("table").querySelectorAll("thead th")[td.closest("td").cellIndex].textContent), "Teacher noteOnly teachers see this");
    await page.focus(field);
    await page.keyboard.type("Phone on the desk");
    await page.keyboard.press("Enter");
    await page.keyboard.type("taken away at 10:12");
    await page.$eval(field, (el) => el.blur());
    await page.waitForFunction((s) => document.querySelector(s)?.classList.contains("is-saved"), { timeout: 10000 }, field);
    const stored = async () => (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.participants.find((p) => p.username === other).teacherNote;
    assert.equal(await stored(), "Phone on the desk\ntaken away at 10:12");
    for (const present of ["0", "1"]) {
      await click(page, `${row} .sl-exam-attendance-present`);
      await page.waitForSelector(`${row}[data-present="${present}"]`, { timeout: 10000 });
      assert.equal(await page.$eval(field, (el) => el.value), "Phone on the desk\ntaken away at 10:12", `the note stays at present=${present}`);
    }
    assert.equal(await stored(), "Phone on the desk\ntaken away at 10:12", "present, absent and present again leave it");
    assert.ok(await page.$(`${row}[data-group="B"]`), "and the group is as it was");
  });

  test("started from its page, a present student sees their handout as a student with the practice variant, and its attachments", async () => {
    const screen = await teacher.page.browserContext().newPage();
    try {
      await screen.goto(`${applicationUrl}/exam/sittings/${sitting.id}/screen`, { waitUntil: "domcontentloaded" });
      await screen.waitForSelector(".sl-exam-screen-label", { timeout: 20000 });
      await screen.waitForFunction(() => document.querySelector(".sl-exam-screen-label").textContent === "Not started yet", { timeout: 10000 });
      const page = teacher.page;
      // The screen opened in front; a tab in the background runs no
      // requestAnimationFrame, and a click there never lands.
      await page.bringToFront();
      await click(page, ".sl-exam-live-start");
      await page.waitForFunction(() => document.querySelector(".sl-exam-live-badge")?.dataset.state === "open", { timeout: 10000 });
      await screen.waitForFunction(() => document.querySelector(".sl-exam-screen-label").textContent === "Closes in", { timeout: 15000, polling: 250 });
      const onScreen = await screen.evaluate(() => ({ remaining: document.querySelector(".sl-exam-screen-remaining").textContent, summary: Boolean(document.querySelector(".sl-exam-screen-summary")), text: document.body.innerText }));
      assert.match(onScreen.remaining, /^1:(39|40):\d\d$/, "100 minutes from the press");
      assert.equal(onScreen.summary, false, "no counts on the class's view");
      assert.ok(!onScreen.text.includes(other) && !/Group|Gruppe/.test(onScreen.text), "nothing about names or groups");
    } finally {
      await screen.close();
    }

    const entry = (await fetchAs(student, "/exam/api/my/tests")).json.tests.find((t) => t.sittingId === sitting.id);
    assert.equal(entry.kind, "offline");
    assert.equal(entry.handout, "A");
    await openPage(student.page, `/exam/my`, `.sl-exam-attempt-offline[data-sitting="${sitting.id}"] .sl-exam-handout-link`);
    await student.page.waitForSelector("#slExamsButton.sl-exam-open", { timeout: 5000 });

    const text = await handoutText();
    assert.match(text, /HANDOUT-A-TASK/);
    assert.match(text, /HANDOUT-PRACTICE-VARIANT/);
    assert.doesNotMatch(text, /HANDOUT-EXAM-VARIANT|HANDOUT-ANSWER|HANDOUT-TEACHER-HINT|HANDOUT-B-TASK/);
    assert.equal(isFramed(await frameOf(student.page)), false, "the handout page has no frame");
    const fullscreen = await student.page.evaluate(() => document.documentElement.requestFullscreen().then(() => document.fullscreenElement === document.documentElement, () => false));
    assert.equal(fullscreen, true, "the handout page in full screen");
    assert.equal(isFramed(await frameOf(student.page)), false, "has no frame either");
    await student.page.evaluate(() => document.exitFullscreen());
    const loaded = await student.page.$eval(".sl-exam-handout img", (img) => img.complete && img.naturalWidth > 0);
    assert.ok(loaded, "the image is loaded");
    assert.ok(await served(student, image), "the image is served");
    assert.ok(await served(student, starter), "the starter archive is served");
    assert.equal(await served(student, imageB), false, "the other group's image is not");
    assert.equal(await served(student, `/exam/my/sittings/${sitting.id}/handout?ve=1`), true);
    await openPage(student.page, `/md/${handoutA}`, "body");
    const corpus = await student.page.evaluate(() => document.body.innerText);
    assert.doesNotMatch(corpus, /HANDOUT-A-TASK/, "the file's own URL stays refused");
    const tree = await student.page.evaluate(() => [...document.querySelectorAll("#sidebar a")].map((a) => a.getAttribute("href")));
    assert.ok(!tree.some((href) => href?.includes("test-exam-handout")), "and the tree does not list it");
    await openPage(student.page, `/md/test-exam-practice-question.md?handoutViews=1`, "body");
    assert.doesNotMatch(await student.page.evaluate(() => document.body.innerText), /exam variant/i, "no other page shows the exam variant");
  });

  test("marking absent, arriving late and changing the group take effect at the student's next request", async () => {
    await attendance({ present: false });
    assert.equal(await handoutText(), null, "absent: refused");
    assert.equal(await served(student, image), false, "and the image too");
    assert.ok(!(await fetchAs(student, "/exam/api/my/tests")).json.tests.some((t) => t.sittingId === sitting.id));
    await attendance({ present: true });
    assert.match(await handoutText(), /HANDOUT-A-TASK/, "arriving late, without a new start");
    // The open handout page reloads itself on a change of group; anything
    // evaluated on it meanwhile would be cut off, so the reload is waited for.
    const reloadedWith = (task) =>
      student.page.waitForFunction((text) => document.querySelector(".sl-exam-handout")?.textContent.includes(text), { timeout: 15000, polling: 250 }, task);
    await attendance({ group: "B" });
    await reloadedWith("HANDOUT-B-TASK");
    const b = await handoutText();
    assert.match(b, /HANDOUT-B-TASK/);
    assert.doesNotMatch(b, /HANDOUT-A-TASK/);
    assert.doesNotMatch(b, /HANDOUT-B-PROPERTY|fach:/, "the handout shows nothing of its frontmatter");
    assert.equal(await served(student, image), false, "handout A's image goes with the group");
    assert.ok(await served(student, imageB));
    await attendance({ group: "A" });
    await reloadedWith("HANDOUT-A-TASK");
  });

  test("extending moves the window for everyone, and the solution page is a teacher's alone", async () => {
    const before = (await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/live`)).json.sitting.closesAt;
    const extended = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/extend`, { method: "POST", body: { minutes: 10 } });
    assert.equal(extended.status, 200, JSON.stringify(extended.json));
    assert.equal(Date.parse(extended.json.closesAt) - Date.parse(before), 10 * 60000);
    assert.equal((await fetchAs(student, "/exam/api/my/tests")).json.tests.find((t) => t.sittingId === sitting.id).closesAt, extended.json.closesAt);

    const deck = `/exam/tests/${offline.id}/handouts/A/solution`;
    await openPage(teacher.page, `${deck}`, ".sl-exam-handout");
    const solution = await teacher.page.evaluate(() => document.querySelector(".sl-exam-handout").textContent);
    assert.match(solution, /HANDOUT-ANSWER/);
    assert.match(solution, /HANDOUT-EXAM-VARIANT/);
    assert.doesNotMatch(solution, /HANDOUT-PRACTICE-VARIANT|HANDOUT-TEACHER-HINT/);
    // A handout is running text: the solution is a page, not a presentation.
    assert.equal(await teacher.page.evaluate(() => document.querySelector(".reveal .slides") === null), true, "the solution is no deck");
    // Not the shared account's name: it is `student`, a word the fixture's prose uses.
    assert.ok(!solution.includes(other), "no participant's name");
    assert.deepEqual(await fetchAs(student, deck), await fetchAs(student, absent), "a student finds no solution page");
    await setPreferences(teacher, { vt: 0 });
    try {
      assert.deepEqual(await fetchAs(teacher, deck), await fetchAs(teacher, absent), "nor does a teacher in student view");
    } finally {
      await setPreferences(teacher, {});
    }
  });

  test("when the window closes the handout and its attachment are refused, and the open page says so", async () => {
    await openPage(student.page, `/exam/my/sittings/${sitting.id}/handout`, ".sl-exam-handout");
    const ended = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
    assert.equal(ended.status, 200, JSON.stringify(ended.json));
    await student.page.waitForSelector(".sl-exam-handout .sl-exam-handout-closed", { timeout: 10000 });
    assert.doesNotMatch(await student.page.$eval(".sl-exam-handout", (div) => div.textContent), /HANDOUT-A-TASK/);
    assert.equal(await handoutText(), null, "the page is refused");
    assert.equal(await served(student, image), false, "the image right after closing");
    assert.equal(await served(student, starter), false, "and the archive");
    assert.ok(!(await fetchAs(student, "/exam/api/my/tests")).json.tests.some((t) => t.sittingId === sitting.id));
  });

  test("an offline test reaches no student and no teacher in student view, and with a result in its column it stays", async () => {
    for (const [method, reference, body] of [
      ["POST", `/exam/api/courses/${course.id}/offline-tests`, { name: "X", durationMinutes: 10, gradebookKind: "test" }],
      ["POST", `/exam/api/sittings/${sitting.id}/start`],
      ["PUT", `/exam/api/sittings/${sitting.id}/participants/${other}`, { present: false }],
    ]) {
      assert.equal((await fetchAs(student, reference, { method, body })).status, 403, `${method} ${reference}`);
    }
    assert.deepEqual(await fetchAs(student, `/exam/tests/${offline.id}/handouts/A/preview`), await fetchAs(student, absent));
    const column = (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json.assessmentId;
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column}/results/${student.username.toLowerCase()}`, { method: "PUT", body: { percent: 80 } })).status, 200);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${offline.id}`, { method: "DELETE" })).status, 409);
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column}`, { method: "DELETE" })).status, 409, "the column goes with its test only");
  });

  test("the factor A:B: a slider in the column's dialog raises group B, the sheet marks it, and the student sees what it did", async () => {
    const username = student.username.toLowerCase();
    const column = (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json.assessmentId;
    const result = `/exam/api/assessments/${column}/results/${username}`;
    // The column above holds a percentage; out of 24 points from here on.
    assert.equal((await fetchAs(teacher, result, { method: "DELETE" })).status, 200);
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column}`, { method: "PUT", body: { maxPoints: 24 } })).status, 200);
    assert.equal((await fetchAs(teacher, result, { method: "PUT", body: { points: 18 } })).status, 200);
    await attendance({ present: true, group: "B" });

    const page = teacher.page;
    const openSheet = async () => {
      await openPage(page, `/exam/courses/${course.id}/gradebook`, `th[data-column="${column}"] .sl-exam-column-edit`);
    };
    await openSheet();
    assert.equal(await page.$(`th[data-column="${column}"] .sl-exam-group-factor-mark`), null, "1:1 is not marked");
    await click(page, `th[data-column="${column}"] .sl-exam-column-edit`);
    await page.waitForSelector("dialog[open] input.sl-exam-group-factor", { timeout: 10000 });
    assert.equal(await page.$eval("dialog[open] .sl-exam-group-factor-ratio", (o) => o.textContent), "A 1,00 : B 1,00");
    await page.focus("dialog[open] input.sl-exam-group-factor");
    for (let step = 0; step < 4; step += 1) await page.keyboard.press("ArrowRight");
    assert.equal(await page.$eval("dialog[open] .sl-exam-group-factor-ratio", (o) => o.textContent), "A 1,00 : B 1,20", "four steps to the right");
    await page.waitForFunction(() => document.querySelector("dialog[open] input.sl-exam-group-factor")?.classList.contains("is-saved"), { timeout: 10000, polling: 100 });
    const stored = [];
    for (const semester of ["ws", "ss"]) {
      stored.push(...(await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${semester}`)).json.columns.filter((c) => c.id === column));
    }
    assert.deepEqual(stored.map((c) => c.groupFactor), [{ a: 1, b: 1.2 }], "saved as the knob is let go");
    await click(page, "dialog[open] .sl-exam-column-close");
    await page.waitForFunction((id) => document.querySelector(`th[data-column="${id}"] .sl-exam-group-factor-mark`), { timeout: 20000, polling: 250 }, String(column));

    const sheet = await page.evaluate((id, name) => ({
      title: document.querySelector(`th[data-column="${id}"]`).title,
      field: document.querySelector(`input.sl-exam-cell[data-assessment="${id}"][data-student="${name}"]`).value,
      counted: document.querySelector(`input.sl-exam-cell[data-assessment="${id}"][data-student="${name}"]`).parentElement.querySelector(".sl-exam-counted").textContent.replace(/\s/g, " "),
    }), String(column), username);
    assert.match(sheet.title, /A 1,00 : B 1,20/, "hovering the header shows the ratio");
    assert.deepEqual([sheet.field, sheet.counted], ["18", "→ 90 %"], "the field keeps the points, the counted value beside it");
    const grade = await page.$eval(`td[data-column="${column}"]:has(input.sl-exam-cell[data-student="${username}"]) .sl-exam-points-grade`, (span) => span.textContent);
    assert.equal(grade, "1", "the grade is the raised result's: 90 % is a 1 (gradebook-points-column-grade)");

    // The student sees the test once it is released (offline-test-grade-release).
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${offline.id}/release`, { method: "PUT" })).status, 200);
    await setPreferences(student, { lang: "de" });
    try {
      await openPage(student.page, `/exam/my`, "#markdown-content");
      await student.page.waitForFunction(() => document.querySelector(".sl-exam-results")?.textContent.includes("POS Langtest 1"), { timeout: 20000, polling: 250 });
      const own = await student.page.evaluate(() => document.querySelector(".sl-exam-results").textContent);
      assert.match(own, /18\/24 · ×1,20 \(Gruppe B\) → 90\s%/, "the student sees the factor and the result it gave");
    } finally {
      await setPreferences(student, {});
    }

    // Back to the middle with 1:1, and no slider for a test with one handout.
    await click(page, `th[data-column="${column}"] .sl-exam-column-edit`);
    await page.waitForSelector("dialog[open] .sl-exam-group-factor-reset", { timeout: 10000 });
    await click(page, "dialog[open] .sl-exam-group-factor-reset");
    await page.waitForFunction(() => document.querySelector("dialog[open] input.sl-exam-group-factor")?.classList.contains("is-saved"), { timeout: 10000, polling: 100 });
    assert.equal(await page.$eval("dialog[open] .sl-exam-group-factor-ratio", (o) => o.textContent), "A 1,00 : B 1,00");
    await click(page, "dialog[open] .sl-exam-column-close");
    await page.waitForFunction((id) => document.querySelector(`th[data-column="${id}"] .sl-exam-column-edit`) && !document.querySelector(`th[data-column="${id}"] .sl-exam-group-factor-mark`), { timeout: 20000, polling: 250 }, String(column));

    const single = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "POS Kurztest 1", durationMinutes: 20, gradebookKind: "test", handoutA },
    });
    assert.equal(single.status, 200, JSON.stringify(single.json));
    await openSheet();
    await click(page, `th[data-column="${single.json.assessmentId}"] .sl-exam-column-edit`);
    await page.waitForSelector("dialog[open] .sl-exam-column-close", { timeout: 10000 });
    assert.equal(await page.$("dialog[open] input.sl-exam-group-factor"), null, "one handout, no slider");
    await click(page, "dialog[open] .sl-exam-column-close");
  });

  test("the release: an unreleased column is marked, its notice counts the results and releases them, take-back needs a second click, and the student sees the result only once released", async () => {
    const username = student.username.toLowerCase();
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "POS Freigabe", durationMinutes: 50, gradebookKind: "test" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    assert.equal(created.json.released, false, "a new offline test starts unreleased");
    const testId = created.json.id;
    const column = created.json.assessmentId;
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column}`, { method: "PUT", body: { maxPoints: 24 } })).status, 200);
    const page = teacher.page;
    const head = `th[data-column="${column}"]`;
    const notice = `${noticeLine(column)}[data-test="${testId}"]`;
    const studentSees = async () => {
      await openPage(student.page, `/exam/my`, "#markdown-content");
      await student.page.waitForFunction(() => document.querySelector(".sl-exam-results"), { timeout: 20000, polling: 250 });
      return student.page.evaluate(() => document.querySelector(".sl-exam-results").textContent.includes("POS Freigabe"));
    };
    const released = async () => (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json.released;

    await openPage(page, `/exam/courses/${course.id}/gradebook`, `${head} .sl-exam-column-edit`);
    const marked = await page.evaluate((selector) => {
      const th = document.querySelector(selector);
      return { tinted: th.classList.contains("sl-exam-unreleased"), mark: th.querySelector(".sl-exam-release-mark")?.title ?? null, title: th.title };
    }, head);
    assert.equal(marked.tinted, true, "the header is tinted");
    assert.match(marked.mark ?? "", /do not see these results|sehen diese Ergebnisse noch nicht/, "the mark says so on hover");
    assert.match(marked.title, /do not see these results|sehen diese Ergebnisse noch nicht/, "and so does the header's tooltip");
    await openReleaseList(page);
    assert.match(await page.$eval(notice, (p) => p.textContent), /no results entered|kein Ergebnis eingetragen/, "an empty column's notice says nothing is entered yet");
    assert.ok(await page.$(`${notice} .sl-exam-release-all`), "and carries Release all, naming the column too");

    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column}/results/${username}`, { method: "PUT", body: { points: 18 } })).status, 200);
    assert.equal(await studentSees(), false, "the student does not see an unreleased result");
    await openPage(page, `/exam/courses/${course.id}/gradebook`, ".sl-exam-release-summary-toggle");
    await openReleaseList(page);
    const noticeText = await page.$eval(notice, (p) => p.textContent);
    assert.match(noticeText, /POS Freigabe/, "the notice names the test");
    assert.match(noticeText, /\b1\b/, "and counts its result");

    // Released from the notice, without a reload: notice and mark go together.
    await page.evaluate(() => {
      window.slNoReload = true;
    });
    await releaseFromNotice(page, column);
    await page.waitForFunction((selector, th) => !document.querySelector(selector) && document.querySelector(`${th} .sl-exam-column-edit`) && !document.querySelector(`${th} .sl-exam-release-mark`), { timeout: 20000, polling: 250 }, notice, head);
    assert.equal(await page.evaluate(() => window.slNoReload === true), true, "the page was not reloaded");
    assert.equal(await page.$eval(head, (th) => th.classList.contains("sl-exam-unreleased")), false, "the tint went with it");
    assert.equal(await released(), true);
    assert.equal(await studentSees(), true, "released, the student sees the result");

    // Take-back in the column's dialog needs the second click.
    await click(page, `${head} .sl-exam-column-edit`);
    await page.waitForSelector("dialog[open] .sl-exam-release-take-back", { timeout: 10000 });
    await confirmByClick(page, "dialog[open] .sl-exam-release-take-back", {
      between: async () => assert.equal(await released(), true, "one click alone takes nothing back"),
    });
    await page.waitForSelector("dialog[open] .sl-exam-release-all", { timeout: 10000 });
    assert.equal(await released(), false, "the second click takes it back");
    assert.equal(await studentSees(), false, "taken back, the student no longer sees it");

    // Released again from the dialog; closing it redraws the header.
    await click(page, "dialog[open] .sl-exam-release-all");
    await page.waitForSelector("dialog[open] .sl-exam-release-take-back", { timeout: 10000 });
    assert.equal(await released(), true, "released from the column's dialog");
    await click(page, "dialog[open] .sl-exam-column-close");
    await page.waitForFunction((th) => document.querySelector(`${th} .sl-exam-column-edit`) && !document.querySelector(`${th} .sl-exam-release-mark`), { timeout: 20000, polling: 250 }, head);
    assert.equal(await studentSees(), true);
  });

  test("the release of hand-entered columns: one notice per open column, empty or not, Release all from the notice, and release and take-back in a homework's dialog", async () => {
    const username = student.username.toLowerCase();
    const startsOn = (await fetchAs(teacher, "/exam/api/years")).json.current.startsOn;
    const add = async (body) => {
      const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { date: startsOn, ...body } });
      assert.equal(created.status, 200, JSON.stringify(created.json));
      assert.equal(created.json.released, false, `a new ${body.kind} starts unreleased`);
      return created.json;
    };
    const homework = await add({ kind: "homework", name: "HÜ Freigabe", maxPoints: 10 });
    const quickie = await add({ kind: "shorttest", name: "Quickie Freigabe", maxPoints: 10 });
    const round = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "plusminus", date: startsOn } });
    assert.equal(round.status, 200, JSON.stringify(round.json));
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${quickie.id}/results/${username}`, { method: "PUT", body: { points: 7 } })).status, 200);
    const page = teacher.page;
    const notice = noticeLine;
    const head = (column) => `th[data-column="${column.id}"]`;
    const columnState = async (column) =>
      (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.find((c) => c.id === column.id).released;
    try {
      await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-release-summary-toggle");
      await openReleaseList(page);
      const drawn = await page.evaluate(
        (ids) => ({
          notices: [...document.querySelectorAll(".sl-exam-release-notice")].map((p) => p.dataset.column),
          heads: [...document.querySelectorAll("th.sl-exam-column-head")].map((th) => th.dataset.column),
          texts: Object.fromEntries(ids.map((id) => [id, document.querySelector(`.sl-exam-release-notice[data-column="${id}"]`)?.textContent ?? null])),
          tinted: ids.slice(0, 2).map((id) => document.querySelector(`th[data-column="${id}"]`).classList.contains("sl-exam-unreleased")),
          round: document.querySelector(`th[data-column="${ids[2]}"]`).classList.contains("sl-exam-unreleased"),
        }),
        [String(homework.id), String(quickie.id), String(round.json.id)]
      );
      assert.match(drawn.texts[homework.id], /HÜ Freigabe.*(no results entered|kein Ergebnis eingetragen)/, "an empty column has its notice");
      assert.match(drawn.texts[quickie.id], /Quickie Freigabe.*\b1\b/, "a column with a result counts it");
      assert.equal(drawn.texts[round.json.id], null, "participation has no notice");
      assert.deepEqual(drawn.tinted, [true, true], "both headers are tinted");
      assert.equal(drawn.round, false, "participation's header is not");
      const inSheetOrder = drawn.heads.filter((id) => drawn.notices.includes(id));
      assert.deepEqual(drawn.notices, inSheetOrder, "one line per open column, in the sheet's order");
      assert.equal(await page.$$eval(".sl-exam-release-summary", (notices) => notices.length), 1, "one notice above the sheet");
      const columnsBefore = drawn.notices.length;
      const countIn = (text) => text.match(/^(\d+) columns? hidden from students/)?.[1];
      assert.equal(countIn(await releaseSummaryText(page)), String(columnsBefore), `it counts the open columns: ${await releaseSummaryText(page)}`);

      // Released from its notice, without a reload: only that notice and mark go.
      await page.evaluate(() => {
        window.slNoReload = true;
      });
      await releaseFromNotice(page, homework);
      await page.waitForFunction(
        (gone, th) => !document.querySelector(gone) && document.querySelector(`${th} .sl-exam-column-edit`) && !document.querySelector(`${th} .sl-exam-release-mark`),
        { timeout: 20000, polling: 250 },
        notice(homework),
        head(homework)
      );
      assert.equal(await page.evaluate(() => window.slNoReload === true), true, "the page was not reloaded");
      assert.ok(await page.$(notice(quickie)), "the other column's line stays");
      assert.equal(countIn(await releaseSummaryText(page)), String(columnsBefore - 1), "and the notice counts one column less");
      assert.equal(await columnState(homework), true);

      // Take-back in the homework's dialog needs the second click; released again there.
      await click(page, `${head(homework)} .sl-exam-column-edit`);
      await page.waitForSelector("dialog[open] .sl-exam-release-take-back", { timeout: 10000 });
      await confirmByClick(page, "dialog[open] .sl-exam-release-take-back", {
        between: async () => assert.equal(await columnState(homework), true, "one click alone takes nothing back"),
      });
      await page.waitForSelector("dialog[open] .sl-exam-release-all", { timeout: 10000 });
      assert.equal(await columnState(homework), false, "the second click takes it back");
      await click(page, "dialog[open] .sl-exam-release-all");
      await page.waitForSelector("dialog[open] .sl-exam-release-take-back", { timeout: 10000 });
      assert.equal(await columnState(homework), true, "released from the dialog");
      await click(page, "dialog[open] .sl-exam-column-close");
      await page.waitForFunction((th) => document.querySelector(`${th} .sl-exam-column-edit`) && !document.querySelector(`${th} .sl-exam-release-mark`), { timeout: 20000, polling: 250 }, head(homework));

      // A participation round's dialog offers no release.
      await click(page, `th[data-column="${round.json.id}"] .sl-exam-column-edit`);
      await page.waitForSelector("dialog[open] .sl-exam-column-close", { timeout: 10000 });
      assert.equal(await page.$("dialog[open] .sl-exam-release-field"), null, "no release for participation");
      await click(page, "dialog[open] .sl-exam-column-close");
    } finally {
      // Nothing of these columns is left open for the checks after this one.
      for (const column of [homework, quickie]) await fetchAs(teacher, `/exam/api/assessments/${column.id}/release`, { method: "PUT" });
    }
  });

  test("the attendance page on the seating plan: presence and group on the seats, the groups suggested in two clicks, and a student moved for the sitting only", async () => {
    const page = teacher.page;
    const username = student.username.toLowerCase();
    const classId = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.classId;
    const planPath = `/exam/api/classes/${classId}/seating`;
    const two = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "POS Sitzplan", durationMinutes: 50, gradebookKind: "test", handoutA, handoutB } });
    assert.equal(two.status, 200, JSON.stringify(two.json));
    const seated = (await fetchAs(teacher, `/exam/api/tests/${two.json.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 60 * 60000).toISOString() } })).json;
    if ((await fetchAs(teacher, planPath)).json) await fetchAs(teacher, planPath, { method: "DELETE" });
    const plan = (await fetchAs(teacher, planPath, { method: "POST" })).json;
    const front = plan.benches.find((bench) => bench.x === 1 && bench.y === 0);
    const second = plan.benches.find((bench) => bench.x === 3 && bench.y === 0);
    await fetchAs(teacher, `${planPath}/seats/${username}`, { method: "PUT", body: { benchId: front.id, side: 0 } });
    await fetchAs(teacher, `${planPath}/seats/${other}`, { method: "PUT", body: { benchId: front.id, side: 1 } });
    const seat = (bench, side, who) => `.sl-exam-live-plan .sl-exam-seat[data-bench="${bench.id}"][data-side="${side}"] .sl-exam-seat-card[data-username="${who}"]`;
    const mine = seat(front, 0, username);
    const row = (who) => `.sl-exam-attendance-table tr[data-username="${who}"]`;
    try {
      await openPage(page, `/exam/sittings/${seated.id}/live`, ".sl-exam-live-modes:not([hidden]) [data-mode=plan]");
      await page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
      await click(page, ".sl-exam-live-modes [data-mode=plan]");
      await page.waitForSelector(`${mine} .sl-exam-seat-present input`, { visible: true, timeout: 10000 });
      assert.equal(await page.$eval(".sl-exam-attendance-table", (table) => table.offsetParent === null), true, "the table gives way to the plan");
      assert.match(await page.$eval(".sl-exam-seating-sitting-hint", (p) => p.textContent), /this sitting only/, "the line above the plan says what moving does");
      const sizeOf = () => page.$eval(mine, (card) => ({ width: card.offsetWidth, height: card.offsetHeight }));
      const size = await sizeOf();

      // Absent on the seat: dimmed, the table follows, and the student stays where they sit.
      await click(page, `${mine} .sl-exam-seat-present input`);
      await page.waitForSelector(`${mine}[data-present="0"]`, { timeout: 10000 });
      assert.equal(await page.$eval(row(username), (tr) => tr.dataset.present), "0", "the table shows the student absent");
      assert.ok(Number(await page.$eval(mine, (card) => getComputedStyle(card).opacity)) < 1, "the seat is dimmed");
      await click(page, `${mine} .sl-exam-seat-present input`);
      await page.waitForSelector(`${mine}[data-present="1"]`, { timeout: 10000 });

      // B on the seat: coloured as group B, in the table too, and kept on reload.
      await click(page, `${mine} .sl-exam-attendance-group[data-group="B"]`);
      await page.waitForSelector(`${mine}[data-group="B"]`, { timeout: 10000 });
      assert.equal(await page.$eval(row(username), (tr) => tr.dataset.group), "B");
      assert.deepEqual(await sizeOf(), size, "the seat keeps its size when a control changes");
      const arrangement = (await fetchAs(teacher, `/exam/api/sittings/${seated.id}/seating`)).json;
      assert.equal(arrangement.own, false, "a click on a control moved nobody");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(`${mine}[data-group="B"]`, { visible: true, timeout: 20000 });
      assert.match(await page.$eval(mine, (card) => card.title), /\n\nOn the seating plan:/, "hovering the seat explains it");

      // The suggestion: armed by the first click, applied by the second; left-hand seat A, right-hand seat B.
      await page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
      assert.match(await page.$eval(".sl-exam-suggest-groups", (b) => b.title), /left-hand seat of a bench gets group A/);
      await confirmByClick(page, ".sl-exam-suggest-groups", {
        between: async () => assert.ok(await page.$(`${mine}[data-group="B"]`), "nothing changed after one click"),
      });
      await page.waitForSelector(`${mine}[data-group="A"]`, { timeout: 10000 });
      assert.equal(await page.$eval(seat(front, 1, other), (card) => card.dataset.group), "B");
      assert.equal(await page.$eval(row(username), (tr) => tr.dataset.group), "A", "the table follows");
      const said = await page.$$eval("sl-exam-live .sl-exam-message", (lines) => lines.map((p) => p.textContent).filter(Boolean));
      assert.deepEqual(said, ["Groups suggested: 1 in group A, 1 in group B, 0 kept their group (absent or without a seat)."], "the page says how many went where");

      // Dragged for this sitting: on the new seat, marked as its own, the class's plan unchanged.
      // The front row is the bottom one, at the teacher's wall: in the middle of the window, so both ends of the drag are on screen.
      await page.$eval(`.sl-exam-live-plan .sl-exam-bench[data-bench-id="${front.id}"]`, (bench) => bench.scrollIntoView({ block: "center" }));
      const from = await (await page.$(seat(front, 1, other))).boundingBox();
      const to = await (await page.$(`.sl-exam-live-plan .sl-exam-seat[data-bench="${second.id}"][data-side="0"]`)).boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + 4);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2 + 10, from.y + 14, { steps: 3 });
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
      await page.mouse.up();
      await page.waitForSelector(seat(second, 0, other), { timeout: 10000 });
      await page.waitForSelector(".sl-exam-seating-own", { visible: true, timeout: 5000 });
      const classSeats = (await fetchAs(teacher, planPath)).json.benches.find((bench) => bench.id === front.id).seats.map((person) => person?.username ?? null);
      assert.deepEqual(classSeats, [username, other], "the class's plan is unchanged");

      // The popup from the sitting's page shows the sitting's seat.
      // The plan is cut to its benches, so the line above it may now sit under the sticky top bar.
      await page.$eval(".sl-exam-live-mode-line .sl-exam-seating-button", (button) => button.scrollIntoView({ block: "center" }));
      await click(page, ".sl-exam-live-mode-line .sl-exam-seating-button");
      await page.waitForSelector(".sl-exam-seating-popup .sl-exam-bench", { timeout: 10000 });
      await page.keyboard.type(other);
      await page.waitForSelector(`.sl-exam-seating-popup .sl-exam-seat[data-bench="${second.id}"][data-side="0"] .sl-exam-seat-card[data-username="${other}"][data-match="1"]`, { timeout: 5000 });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".sl-exam-seating-popup"), { timeout: 5000 });

      // Back to the class's plan, in two clicks.
      await confirmByClick(page, ".sl-exam-seating-reset");
      await page.waitForSelector(seat(front, 1, other), { timeout: 10000 });
      assert.equal(await page.$(".sl-exam-seating-own"), null);
    } finally {
      await page.evaluate(() => {
        try {
          window.localStorage.removeItem("sl-exam-live-mode");
        } catch {
          // Nothing kept.
        }
      });
      await fetchAs(teacher, planPath, { method: "DELETE" });
    }
  });

  test("the attendance page shows each participant's grade, in the table and on the seat, framed by the grade, and a typed result arrives without reload", async () => {
    const page = teacher.page;
    const username = student.username.toLowerCase();
    const classId = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.classId;
    const planPath = `/exam/api/classes/${classId}/seating`;
    const made = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "POS Noten", durationMinutes: 50, gradebookKind: "test", handoutA, handoutB } });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    const columnId = (await fetchAs(teacher, `/exam/api/tests/${made.json.id}`)).json.column;
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${columnId}`, { method: "PUT", body: { maxPoints: 24 } })).status, 200);
    const graded = (await fetchAs(teacher, `/exam/api/tests/${made.json.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 60 * 60000).toISOString() } })).json;
    // Points that give `grade` on the instance's scale, best grade first.
    const scale = (await fetchAs(teacher, `/exam/api/courses/${course.id}/scale`)).json;
    const gradeOf = (points) => scale.find((band) => (points / 24) * 100 >= band.minPercent)?.grade ?? 5;
    const pointsFor = (grade) => [...Array(25).keys()].find((points) => gradeOf(points) === grade);
    const type = async (who, points) => {
      const answer = await fetchAs(teacher, `/exam/api/assessments/${columnId}/results/${who}`, points === null ? { method: "DELETE" } : { method: "PUT", body: { points } });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
    };
    if ((await fetchAs(teacher, planPath)).json) await fetchAs(teacher, planPath, { method: "DELETE" });
    const plan = (await fetchAs(teacher, planPath, { method: "POST" })).json;
    const front = plan.benches.find((bench) => bench.x === 1 && bench.y === 0);
    await fetchAs(teacher, `${planPath}/seats/${username}`, { method: "PUT", body: { benchId: front.id, side: 0 } });
    await fetchAs(teacher, `${planPath}/seats/${other}`, { method: "PUT", body: { benchId: front.id, side: 1 } });
    const row = (who) => `.sl-exam-attendance-table tr[data-username="${who}"]`;
    const seat = (who) => `.sl-exam-live-plan .sl-exam-bench .sl-exam-seat-card[data-username="${who}"]`;
    const shown = (who) =>
      page.$eval(row(who), (tr) => {
        const cell = tr.querySelector("td.sl-exam-live-grade");
        return { text: cell.textContent, grade: cell.dataset.grade ?? null, title: cell.title, tone: tr.cells[0].dataset.gradeTone ?? null, nameTitle: tr.cells[0].title };
      });
    try {
      // Both in group B: the fill stays the group's, only the frame says the grade.
      for (const who of [username, other]) await fetchAs(teacher, `/exam/api/sittings/${graded.id}/participants/${who}`, { method: "PUT", body: { group: "B" } });
      await type(username, 18);
      await openPage(page, `/exam/sittings/${graded.id}/live`, `${row(other)} td.sl-exam-live-grade`);
      await page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
      const headers = await page.$$eval(".sl-exam-attendance-table thead th", (ths) => ths.map((th) => [th.textContent, th.title]));
      assert.deepEqual(headers.map(([text]) => text), ["Student", "Present", "Group", "Grade", "Teacher noteOnly teachers see this"], "the grade after the group, before the note");
      assert.match(headers[3][1], /as the gradebook counts it/, "the header explains where the grade comes from");
      const mine = await shown(username);
      const expected = gradeOf(18);
      assert.deepEqual([mine.text, mine.grade], [String(expected), String(expected)], "the grade the sheet counts for 18/24");
      assert.match(mine.title, /^18\/24 · 75(\.0)?\s?%\n/, "the sheet's hover text first");
      assert.match(mine.title, /as the gradebook counts it/, "then the explanation");
      assert.match(mine.nameTitle, /frame shows the grade/, "the name's cell says what its frame means");
      const theirs = await shown(other);
      assert.deepEqual([theirs.text, theirs.grade, theirs.tone], ["–", null, null], "no result: a dash and no frame");
      const live = (await fetchAs(teacher, `/exam/api/sittings/${graded.id}/live`)).json.participants.find((p) => p.username === username);
      assert.equal(live.grade, expected, "the table shows what the snapshot carries");
      const screen = (await fetchAs(teacher, `/exam/api/sittings/${graded.id}/live?screen=1`)).json.participants;
      assert.ok(screen.every((p) => !("grade" in p) && !("points" in p) && !("value" in p)), "the view for the class carries no result");

      // Typed through the API while the page is open: the row follows, framed, without a reload.
      await page.$eval("sl-exam-live", (element) => (element.dataset.unreloaded = "1"));
      await type(other, pointsFor(1));
      await page.waitForSelector(`${row(other)} td.sl-exam-live-grade[data-grade="1"]`, { timeout: 10000 });
      assert.equal((await shown(other)).tone, "grade-1", "a 1 is framed light green");
      await type(username, pointsFor(5));
      await page.waitForSelector(`${row(username)} td.sl-exam-live-grade[data-grade="5"]`, { timeout: 10000 });
      assert.equal((await shown(username)).tone, "grade-5", "a 5 is framed red");
      assert.equal(await page.$eval("sl-exam-live", (element) => element.dataset.unreloaded), "1", "the same page, never reloaded");
      const frame = await page.$eval(`${row(username)} td`, (td) => getComputedStyle(td).boxShadow);
      assert.match(frame, /inset/, "the frame is an inset shadow");

      // On the plan: the grade on the seat, the frame by grade, the fill by group, the size kept.
      await click(page, ".sl-exam-live-modes [data-mode=plan]");
      await page.waitForSelector(`${seat(username)} .sl-exam-seat-grade[data-grade="5"]`, { visible: true, timeout: 10000 });
      const card = (who) =>
        page.$eval(seat(who), (element) => ({
          tone: element.dataset.gradeTone ?? null,
          grade: element.querySelector(".sl-exam-seat-grade")?.textContent ?? null,
          title: element.title,
          width: element.offsetWidth,
          height: element.offsetHeight,
          shadow: getComputedStyle(element).boxShadow,
          group: element.dataset.group,
          // The grade's line lies inside the card, not cut off by it.
          inside: (() => {
            const line = element.querySelector(".sl-exam-seat-grade").getBoundingClientRect();
            const box = element.getBoundingClientRect();
            return line.top >= box.top && line.bottom <= box.bottom + 0.5;
          })(),
        }));
      const red = await card(username);
      assert.deepEqual([red.tone, red.grade, red.group, red.inside], ["grade-5", "Grade 5", "B", true], "red frame, group B's fill, the grade inside the seat");
      assert.match(red.title, /Grade 5 \(\d+\/24 · /, "the seat's tooltip names the grade and the result");
      assert.match(red.title, /frame shows the grade/, "and what the frame means");
      assert.match(red.shadow, /inset/);
      assert.equal((await card(other)).tone, "grade-1", "a 1 on the plan is framed light green");
      await type(username, pointsFor(3));
      await page.waitForSelector(`${seat(username)} .sl-exam-seat-grade[data-grade="3"]`, { timeout: 10000 });
      assert.equal((await card(username)).tone, "grade-3", "a 3 is framed yellow");
      await type(username, null);
      await page.waitForFunction((selector) => !document.querySelector(`${selector} .sl-exam-seat-grade[data-grade]`), { timeout: 10000 }, seat(username));
      const none = await card(username);
      assert.deepEqual([none.tone, none.grade], [null, ""], "no grade: nothing on the seat, no frame");
      assert.deepEqual([none.width, none.height], [red.width, red.height], "the seat keeps its size with or without a grade");
      // Absent: dimmed, the frame kept.
      await type(username, pointsFor(2));
      await page.waitForSelector(`${seat(username)} .sl-exam-seat-grade[data-grade="2"]`, { timeout: 10000 });
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${graded.id}/participants/${username}`, { method: "PUT", body: { present: false } })).status, 200);
      await page.waitForSelector(`${seat(username)}[data-present="0"][data-grade-tone="grade-2"]`, { timeout: 10000 });
    } finally {
      await page.evaluate(() => {
        try {
          window.localStorage.removeItem("sl-exam-live-mode");
        } catch {
          // Nothing kept.
        }
      });
      await fetchAs(teacher, planPath, { method: "DELETE" });
    }
  });
});

describe("a project's handouts", () => {
  const handouts = ["test-exam-project-handout.md", "test-exam-project-handout-2.md", "test-exam-project-handout-3.md"];
  const projectWeights = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 15, participation: 15, homework: 0 };
  let student;
  let teacher;
  let year;
  let course;
  let second;
  let project;
  let due;

  const dotted = (date) => date.split("-").reverse().join(".");

  /** The student's handout of the project as their browser shows it, or null when refused. */
  async function projectHandout() {
    const reference = `/exam/my/projects/${project}/handout`;
    const answer = await fetchAs(student, reference);
    if (answer.status !== 200 || answer.servedFrom !== reference) return null;
    await openPage(student.page, reference, ".sl-exam-handout");
    return student.page.$eval(".sl-exam-handout", (div) => div.textContent.replace(/\s+/g, " "));
  }

  /** Clicks `selector` on the project page and waits until the page is drawn anew. */
  async function act(page, selector, press = click) {
    await page.$eval(".sl-exam-project", (element) => (element.dataset.stale = "1"));
    await press(page, selector);
    await page.waitForSelector(".sl-exam-project:not([data-stale])", { timeout: 10000 });
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    if (!year) {
      year = (
        await fetchAs(teacher, "/exam/api/years", {
          method: "POST",
          body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" },
        })
      ).json;
    }
    const today = viennaLocal(new Date().toISOString()).date;
    due = today >= year.startsOn && today <= year.endsOn ? today : year.endsOn;
    const klass = await createClassFor(teacher, year.id, { name: "9XPRJ", students: [student.username] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de", weights: projectWeights } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
    const other = await createClassFor(teacher, year.id, { name: "9YPRJ", students: [] });
    assert.equal(other.status, 200, JSON.stringify(other.json));
    second = (await fetchAs(teacher, `/exam/api/classes/${other.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de", weights: projectWeights } })).json;
  });

  after(async () => {
    if (project) await fetchAs(teacher, `/exam/api/projects/${project}/end`, { method: "POST" });
  });

  test("a teacher creates a project from the test list, gives it three handouts, distributes, fills a value and starts it", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests?course=${course.id}`, `.sl-exam-tests-projects[data-course="${course.id}"] .sl-exam-tests-new-project`);
    await click(page, `.sl-exam-tests-projects[data-course="${course.id}"] .sl-exam-tests-new-project`);
    await page.waitForSelector(".sl-exam-project-new-name", { timeout: 10000 });
    await page.type(".sl-exam-project-new-name", "Webshop");
    await page.$eval(
      ".sl-exam-project-new-date",
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("change"));
      },
      due
    );
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-project-new button[type=submit]")]);
    project = Number(new URL(page.url()).pathname.split("/").pop());
    assert.ok(project > 0, page.url());
    await page.waitForSelector(".sl-exam-project .sl-exam-handout-add", { timeout: 15000 });
    assert.equal(await page.$eval(".sl-exam-project", (element) => element.dataset.state), "notStarted");

    for (const [index, path] of handouts.entries()) {
      await click(page, ".sl-exam-handout-add");
      await page.waitForSelector("dialog[open] .sl-exam-picker-search", { timeout: 10000 });
      await page.type("dialog[open] .sl-exam-picker-search", "project-handout");
      await page.$eval(".sl-exam-project", (element) => (element.dataset.stale = "1"));
      await click(page, `dialog[open] .sl-exam-picker-choose[data-path="${path}"]`);
      await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 10000 });
      await page.waitForSelector(`.sl-exam-project:not([data-stale]) .sl-exam-handouts li[data-group="${index + 1}"]`, { timeout: 10000 });
    }
    const shown = await page.$$eval(".sl-exam-handouts li", (lis) => lis.map((li) => [li.dataset.group, li.querySelector(".sl-exam-handout-path").textContent]));
    assert.deepEqual(shown, handouts.map((path, index) => [String(index + 1), path]));
    assert.equal(await page.$$eval(".sl-exam-handout-solution", (links) => links.length), 1, "a solution only for the handout with a private variant");

    // Distributing asks a second time.
    await act(page, ".sl-exam-project-distribute", confirmByClick);
    const username = student.username.toLowerCase();
    assert.equal(await page.$$eval(".sl-exam-project-groups tr[data-username]", (rows) => rows.length), 1);

    // The start is refused while REPO_LINK has no value, and the page says so in red.
    const repo = `.sl-exam-project-variables li[data-variable="REPO_LINK"]`;
    assert.equal(await page.$eval(`${repo} code`, (code) => code.classList.contains("is-missing")), true);
    assert.deepEqual(
      await page.$$eval(".sl-exam-project-variables li[data-auto]", (lis) => lis.map((li) => li.dataset.variable)),
      ["CLASS", "DATE", "DUE_DATE"],
      "the module's three are read-only"
    );
    const refused = await fetchAs(teacher, `/exam/api/projects/${project}/start`, { method: "POST" });
    assert.equal(refused.status, 409);
    assert.match(JSON.stringify(refused.json), /REPO_LINK/);
    await page.focus(`${repo} input`);
    await page.keyboard.type("https://classroom.example/webshop");
    await page.keyboard.press("Tab");
    const stored = async () => (await fetchAs(teacher, `/exam/api/projects/${project}`)).json.variables.find((v) => v.name === "REPO_LINK").value;
    for (let tries = 0; (await stored()) !== "https://classroom.example/webshop"; tries += 1) {
      assert.ok(tries < 40, "the value was saved");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.equal(await projectHandout(), null, "no handout before the start");

    await openPage(page, `/exam/projects/${project}`, ".sl-exam-project-start");
    await act(page, ".sl-exam-project-start");
    assert.equal(await page.$eval(".sl-exam-project", (element) => element.dataset.state), "running");
    const group = (await fetchAs(teacher, `/exam/api/projects/${project}`)).json.students.find((entry) => entry.username === username).group;
    assert.ok([1, 2, 3].includes(group));
  });

  test("the student sees their group's handout with CLASS, DATE and DUE_DATE, another after a move, and none after the end", async () => {
    const username = student.username.toLowerCase();
    const read = (await fetchAs(teacher, `/exam/api/projects/${project}`)).json;
    const group = read.students.find((entry) => entry.username === username).group;
    await openPage(student.page, "/exam/my", `.sl-exam-my-projects a[href="/exam/my/projects/${project}/handout"]`);
    const text = await projectHandout();
    assert.ok(text.includes(`PROJECT-${group}-TASK`), text);
    const today = dotted(viennaLocal(new Date().toISOString()).date);
    assert.ok(text.includes(`Projekt - 9XPRJ - ${today} bis ${dotted(due)}`), text);
    assert.ok(text.includes("https://classroom.example/webshop"), "the teacher's value");
    assert.ok(!text.includes("PROJECT-1-SOLUTION"), "never the private variant");

    // Moved to another group on the teacher's page: the other handout at once.
    const target = group === 3 ? 1 : group + 1;
    const page = teacher.page;
    await openPage(page, `/exam/projects/${project}`, `.sl-exam-project-groups tr[data-username="${username}"] select`);
    await page.select(`.sl-exam-project-groups tr[data-username="${username}"] select`, String(target));
    for (let tries = 0; (await fetchAs(teacher, `/exam/api/projects/${project}`)).json.students.find((entry) => entry.username === username).group !== target; tries += 1) {
      assert.ok(tries < 40, "the group was saved");
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok((await projectHandout()).includes(`PROJECT-${target}-TASK`), "the new group's handout");

    await openPage(page, `/exam/projects/${project}`, ".sl-exam-project-end");
    await act(page, ".sl-exam-project-end", confirmByClick);
    assert.equal(await page.$eval(".sl-exam-project", (element) => element.dataset.state), "ended");
    assert.equal(await projectHandout(), null, "refused after the end");
    await openPage(student.page, "/exam/my", ".sl-exam-my-results");
    assert.equal(await student.page.$(".sl-exam-my-projects"), null, "no longer on the Exams page");
  });

  test("copied into a second course, the project has not started, keeps the handouts and puts everyone in group 1", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/projects/${project}`, ".sl-exam-project-copy");
    await click(page, ".sl-exam-project-copy");
    await page.waitForSelector(".sl-exam-project-copy-target", { timeout: 10000 });
    await page.select(".sl-exam-project-copy-target", String(second.id));
    await page.$eval(
      ".sl-exam-project-copy-date",
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("change"));
      },
      due
    );
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-project-copy-form button[type=submit]")]);
    const copy = Number(new URL(page.url()).pathname.split("/").pop());
    assert.notEqual(copy, project);
    await page.waitForSelector(".sl-exam-project", { timeout: 15000 });
    const read = (await fetchAs(teacher, `/exam/api/projects/${copy}`)).json;
    assert.equal(read.state, "notStarted");
    assert.equal(read.course.id, second.id);
    assert.deepEqual(read.handouts.map((handout) => handout.path), handouts);
    assert.ok(read.students.every((entry) => entry.group === 1), "everyone in group 1");
    assert.equal(read.variables.find((v) => v.name === "REPO_LINK").value, "https://classroom.example/webshop");
  });
});

describe("the References page with the module", () => {
  test("lists a stored path whose page is gone, and stores the page the teacher clicks", async () => {
    const teacher = await sharedSession("teacher");
    const { course } = await examFixture(teacher);
    const page = teacher.page;
    const gone = "renamed-folder/test-exam-homework-handout.md";
    const other = "renamed-folder/no-page-has-this-name.md";
    const create = async (name, stored) => {
      const column = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "homework", name, date: "2027-03-01" } });
      assert.equal(column.status, 200, JSON.stringify(column.json));
      const added = await fetchAs(teacher, `/exam/api/columns/${column.json.id}/handout`, { method: "PUT", body: { path: "test-exam-homework-handout.md" } });
      assert.equal(added.status, 200, JSON.stringify(added.json));
      // What a folder renamed in Obsidian leaves behind: the stored path is the old one.
      const { db } = openDatabase(run.databasePath);
      try {
        db.prepare("UPDATE homework_handout SET path = ? WHERE assessment_id = ?").run(stored, column.json.id);
      } finally {
        db.close();
      }
      return column.json.id;
    };
    const moved = await create("References moved", gone);
    const lost = await create("References lost", other);
    const entry = (id) => `.sl-admin-references[data-part="handouts"] [data-handout="homework-${id}"]`;
    try {
      await openPage(page, "/admin/references", entry(moved));
      const shown = await page.$eval(entry(moved), (element) => ({
        text: element.textContent,
        candidates: [...element.querySelectorAll(".sl-admin-apply")].map((button) => button.dataset.path),
        choose: element.querySelector(".sl-admin-choose").getAttribute("href"),
      }));
      for (const said of ["References moved", "9XGB", "GB", gone]) assert.ok(shown.text.includes(said), `the entry names ${said}`);
      assert.deepEqual(shown.candidates, ["test-exam-homework-handout.md"]);
      assert.equal(shown.choose, `/exam/courses/${course.id}/gradebook?semester=ss`);
      assert.equal(await page.$(`${entry(lost)} .sl-admin-apply`), null, "no page has that file name, so nothing is offered");
      assert.ok(await page.$(`${entry(lost)} .sl-admin-choose`), "but the way to choose another handout is");

      await click(page, `${entry(moved)} .sl-admin-apply`);
      await page.waitForFunction((selector) => document.querySelector(selector) === null && document.querySelector(".sl-admin-applied") !== null, { timeout: 10000 }, entry(moved));
      const handout = (await fetchAs(teacher, `/exam/api/columns/${moved}/handout`)).json;
      assert.deepEqual([handout.path, handout.resolves], ["test-exam-homework-handout.md", true]);
      assert.ok(await page.$(entry(lost)), "the other one is still listed");
    } finally {
      for (const id of [moved, lost]) await fetchAs(teacher, `/exam/api/assessments/${id}`, { method: "DELETE" });
    }
  });
});

describe("an offline test's handout variables", () => {
  const handout = "test-exam-variables-handout.md";
  let student;
  let teacher;
  let course;
  let offline;
  let sitting;

  const pinField = `.sl-exam-test-variables li[data-variable="FRANKLYN_PIN"] input`;
  const pinName = `.sl-exam-test-variables li[data-variable="FRANKLYN_PIN"] code.sl-exam-variable-name`;

  /** Types `value` into the PIN field of the test's page and waits for its save. */
  async function fillPin(value) {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${offline.id}`, pinField);
    await page.$eval(pinField, (input) => (input.value = ""));
    await page.focus(pinField);
    await page.keyboard.type(value);
    await page.keyboard.press("Tab");
    const stored = async () => (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json.variables.find((v) => v.name === "FRANKLYN_PIN").value;
    for (let tries = 0; (await stored()) !== value; tries += 1) {
      assert.ok(tries < 40, `the field saved ${value}`);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    await page.waitForFunction((selector) => !document.querySelector(selector).classList.contains("is-missing"), { timeout: 10000 }, pinName);
  }

  /** The participant's handout as the student's browser shows it. */
  async function handoutText() {
    await openPage(student.page, `/exam/my/sittings/${sitting.id}/handout`, ".sl-exam-handout");
    return student.page.$eval(".sl-exam-handout", (div) => div.textContent.replace(/\s+/g, " "));
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    let year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    if (!year) {
      year = (
        await fetchAs(teacher, "/exam/api/years", {
          method: "POST",
          body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" },
        })
      ).json;
    }
    for (const entry of (await fetchAs(student, "/exam/api/my/tests")).json?.tests ?? []) {
      if (entry.attempt) await fetchAs(student, `/exam/api/attempts/${entry.attempt.attemptId}/submit`, { method: "POST" });
    }
    const klass = await createClassFor(teacher, year.id, { name: "9XVAR", students: [student.username] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
  });

  after(async () => {
    if (sitting?.id) await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
  });

  test("a variable without a value blocks the start and is shown in red; CLASS and DATE are read-only", async () => {
    const answer = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "Quarkus REST Basics", durationMinutes: 50, gradebookKind: "test", handoutA: handout },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    offline = answer.json;
    assert.deepEqual(offline.variables.map((v) => [v.name, v.auto, v.missing]), [["CLASS", true, false], ["DATE", true, false], ["FRANKLYN_PIN", false, true]]);
    const planned = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 5 * 60000).toISOString() } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    sitting = planned.json;

    const page = teacher.page;
    await openPage(page, `/exam/tests/${offline.id}`, ".sl-exam-test-variables");
    const shown = await page.$$eval(".sl-exam-test-variables li", (lis) =>
      lis.map((li) => [li.dataset.variable, Boolean(li.querySelector("input")), li.querySelector("code").classList.contains("is-missing"), li.querySelector(".sl-exam-variable-auto")?.textContent ?? null])
    );
    assert.deepEqual(shown, [
      ["CLASS", false, false, "9XVAR"],
      ["DATE", false, false, viennaLocal(sitting.opensAt).date.split("-").reverse().join(".")],
      ["FRANKLYN_PIN", true, true, null],
    ]);

    const refused = await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/start`, { method: "POST" });
    assert.equal(refused.status, 409);
    assert.match(JSON.stringify(refused.json), /FRANKLYN_PIN/, "the refusal names the variable");
    await openPage(page, `/exam/sittings/${sitting.id}/live`, `.sl-exam-live-missing-variables code[data-variable="FRANKLYN_PIN"].is-missing`);
    assert.equal(await page.$eval(".sl-exam-live-start", (b) => b.disabled), true, "the start button is disabled");
    assert.match(await page.$eval(".sl-exam-live-start-blocked", (s) => s.textContent), /FRANKLYN_PIN/);
    assert.equal((await fetchAs(student, `/exam/api/tests/${offline.id}/variables`, { method: "PUT", body: { values: { FRANKLYN_PIN: "1" } } })).status, 403, "a student");
  });

  test("filled in, the sitting starts and a present participant sees the class, today's date and the PIN, corrected on reload", async () => {
    await fillPin("4711");
    const page = teacher.page;
    await openPage(page, `/exam/sittings/${sitting.id}/live`, ".sl-exam-live-start");
    assert.equal(await page.$(".sl-exam-live-missing-variables"), null, "nothing in red any more");
    await click(page, ".sl-exam-live-start");
    await page.waitForFunction(() => document.querySelector(".sl-exam-live-badge")?.dataset.state === "open", { timeout: 10000 });

    const today = viennaLocal(new Date().toISOString()).date.split("-").reverse().join(".");
    const text = await handoutText();
    assert.match(text, new RegExp(`Test - 9XVAR - ${today.replaceAll(".", "\\.")} - Quarkus REST Basics`));
    assert.match(text, /HANDOUT-VARIABLES-TASK: log in to Franklyn with the PIN 4711\./);
    assert.doesNotMatch(text, /‹|var /, "no variable left over");

    await fillPin("4712");
    assert.match(await handoutText(), /with the PIN 4712\./, "the corrected value after a reload");

    // The file's own page keeps hiding the variables as comments.
    await openPage(page, `/md/${handout}`, "#markdown-content");
    const own = await page.$eval("#markdown-content", (div) => div.textContent);
    assert.match(own, /HANDOUT-VARIABLES-TASK/);
    assert.doesNotMatch(own, /4712|FRANKLYN_PIN|9XVAR/);
  });
});

describe("printing an offline test's handout", () => {
  const handout = "test-exam-print-handout.md";
  let student;
  let teacher;
  let course;
  let offline;
  const sittings = [];

  const prints = `.sl-exam-handouts li[data-group="A"] .sl-exam-handout-prints`;
  const dotted = (iso) => viennaLocal(iso).date.split("-").reverse().join(".");
  const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();

  /** The text of a printed document opened at `href` in the teacher's page, with whether it carries any page chrome. */
  async function printedAt(href) {
    await openPage(teacher.page, href, ".sl-exam-handout");
    return teacher.page.evaluate(() => ({
      text: document.querySelector("#markdown-content").textContent.replace(/\s+/g, " "),
      chrome: Boolean(document.querySelector("#topbar, #sidebar, nav, .sl-exam-bar")),
    }));
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    let year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    if (!year) {
      year = (
        await fetchAs(teacher, "/exam/api/years", {
          method: "POST",
          body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" },
        })
      ).json;
    }
    for (const entry of (await fetchAs(student, "/exam/api/my/tests")).json?.tests ?? []) {
      if (entry.attempt) await fetchAs(student, `/exam/api/attempts/${entry.attempt.attemptId}/submit`, { method: "POST" });
    }
    const klass = await createClassFor(teacher, year.id, { name: "9XPRT", students: [student.username] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
  });

  after(async () => {
    for (const sitting of sittings) await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
  });

  test("disabled while a value is missing, the print opens in a new tab without chrome, filled, with the public variant; the solution's shows the private one", async () => {
    const answer = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "Quickie REST", durationMinutes: 20, gradebookKind: "shorttest", handoutA: handout },
    });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
    offline = answer.json;
    const page = teacher.page;
    const blockedNames = () => page.$$eval(`${prints} .sl-exam-handout-print-blocked code.is-missing`, (codes) => codes.map((code) => code.dataset.variable));

    await openPage(page, `/exam/tests/${offline.id}`, `${prints} .sl-exam-handout-print`);
    assert.equal(await page.$eval(`${prints} .sl-exam-handout-print`, (b) => b.tagName === "BUTTON" && b.disabled), true, "no sitting: disabled");
    assert.equal(await page.$eval(`${prints} .sl-exam-handout-print-solution`, (b) => b.disabled), true);
    assert.deepEqual(await blockedNames(), ["DATE", "ROOM"], "DATE has no value without a sitting");
    const refused = await fetchAs(teacher, `/exam/tests/${offline.id}/handouts/A/print`);
    assert.equal(refused.status, 409);
    assert.match(JSON.stringify(refused.json), /DATE, ROOM/, "the address itself is refused, naming them");

    const planned = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: inDays(2) } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    sittings.push(planned.json);
    await openPage(page, `/exam/tests/${offline.id}`, `${prints} .sl-exam-handout-print`);
    assert.deepEqual(await blockedNames(), ["ROOM"], "a planned sitting dates it");

    const room = `.sl-exam-test-variables li[data-variable="ROOM"] input`;
    await page.focus(room);
    await page.keyboard.type("E42");
    await page.keyboard.press("Tab");
    await page.waitForSelector(`${prints} a.sl-exam-handout-print`, { timeout: 10000 });
    assert.equal(await page.$(`${prints} .sl-exam-handout-print-blocked`), null, "the names go once the value is saved, without a reload");
    assert.equal(await page.$eval(`${prints} a.sl-exam-handout-print`, (a) => a.target), "_blank", "a new tab");

    const opened = teacher.context.waitForTarget((target) => target.url().endsWith(`/exam/tests/${offline.id}/handouts/A/print`), { timeout: 10000 });
    await click(page, `${prints} a.sl-exam-handout-print`);
    const tab = await (await opened).page();
    try {
      await tab.waitForFunction(() => document.querySelector(".sl-exam-handout") && document.body.style.display !== "none", { timeout: 15000 });
      const shown = await tab.evaluate(() => ({
        text: document.querySelector("#markdown-content").textContent.replace(/\s+/g, " "),
        chrome: Boolean(document.querySelector("#topbar, #sidebar, nav, .sl-exam-bar")),
      }));
      assert.equal(shown.chrome, false, "no top bar and no navigation");
      assert.match(shown.text, new RegExp(`Quickie - 9XPRT - ${dotted(planned.json.opensAt).replaceAll(".", "\\.")} - REST \\(Gruppe A\\)`), "the class and the planned date");
      assert.match(shown.text, /HANDOUT-PRINT-TASK: hand the paper in at room E42\./);
      assert.match(shown.text, /PRINT-PUBLIC-VARIANT/);
      assert.doesNotMatch(shown.text, /PRINT-PRIVATE-VARIANT|‹/);
    } finally {
      await tab.close();
    }

    const solution = await printedAt(await page.$eval(`${prints} a.sl-exam-handout-print-solution`, (a) => a.getAttribute("href")));
    assert.equal(solution.chrome, false);
    assert.match(solution.text, /PRINT-PRIVATE-VARIANT/, "the solution's print shows the private variant");
    assert.doesNotMatch(solution.text, /PRINT-PUBLIC-VARIANT/);
    const reference = `/exam/tests/${offline.id}/handouts/A/print`;
    const asStudent = await fetchAs(student, reference);
    assert.ok(asStudent.status !== 200 || asStudent.servedFrom !== reference, "a student is not served it");
  });

  test("a print from a make-up's page shows that sitting's date, the test's page the first started one", async () => {
    const [first] = sittings;
    const started = await fetchAs(teacher, `/exam/api/sittings/${first.id}/start`, { method: "POST" });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const makeup = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: inDays(4) } });
    assert.equal(makeup.status, 200, JSON.stringify(makeup.json));
    sittings.push(makeup.json);

    const page = teacher.page;
    const linePrint = `.sl-exam-live-handouts .sl-exam-handout-prints[data-group="A"] a.sl-exam-handout-print`;
    await openPage(page, `/exam/sittings/${makeup.json.id}/live`, linePrint);
    const href = await page.$eval(linePrint, (a) => a.getAttribute("href"));
    assert.equal(href, `/exam/sittings/${makeup.json.id}/handouts/A/print`);
    assert.match((await printedAt(href)).text, new RegExp(`Quickie - 9XPRT - ${dotted(makeup.json.opensAt).replaceAll(".", "\\.")} - REST`), "the make-up's own date");
    assert.match(
      (await printedAt(`/exam/tests/${offline.id}/handouts/A/print`)).text,
      new RegExp(`Quickie - 9XPRT - ${dotted(new Date().toISOString()).replaceAll(".", "\\.")} - REST`),
      "the test's page: the first started sitting, started today"
    );
  });
});

describe("weights and a test on paper from the pool", () => {
  const other = "pq-other-student";
  let student;
  let teacher;
  let course;
  let questions;
  let freetextId;
  let paper;
  let sitting;

  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  /** Types `value` into the field at `selector`, replacing its text, and leaves it so it saves. */
  async function retype(page, selector, value) {
    await page.waitForSelector(selector, { timeout: 10000 });
    await page.focus(selector);
    // A number field's text is not selected by a triple click: everything is selected by keyboard.
    await page.keyboard.down("Control");
    await page.keyboard.press("a");
    await page.keyboard.up("Control");
    await page.keyboard.type(value);
    await page.keyboard.press("Tab");
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    const fixture = await examFixture(teacher);
    questions = fixture.questions;
    for (const entry of (await fetchAs(student, "/exam/api/my/tests")).json?.tests ?? []) {
      if (entry.attempt) await fetchAs(student, `/exam/api/attempts/${entry.attempt.attemptId}/submit`, { method: "POST" });
    }
    const klass = await createClassFor(teacher, fixture.year.id, { name: "9XPQ", students: [student.username, other] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
    const free = await fetchAs(teacher, "/exam/api/pool/questions", {
      method: "POST",
      body: {
        categoryId: (await fetchAs(teacher, `/exam/api/pool/questions/${questions[0].id}`)).json.categoryId,
        type: "freetext",
        nameDe: "Quickie PUT und PATCH",
        nameEn: "Quickie PUT and PATCH",
        textDe: "<p>Erkläre den Unterschied zwischen PUT und PATCH.</p>",
        textEn: "<p>Explain the difference between PUT and PATCH.</p>",
        solutionDe: "<p>PUT ersetzt die Ressource, PATCH ändert sie.</p>",
        solutionEn: "<p>PUT replaces the resource, PATCH changes it.</p>",
        answers: [],
      },
    });
    assert.equal(free.status, 200, JSON.stringify(free.json));
    freetextId = free.json.question.id;
  });

  after(async () => {
    if (sitting) await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
  });

  test("a weight set on an online test's page: the page shows the total weight, and the student's points are out of it", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Weighted", questionIds: questions.map((q) => q.id) } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const test = created.json;
    const heavy = test.questions.find((question) => question.questionId === questions[1].id);
    const page = teacher.page;
    await openPage(page, `/exam/tests/${test.id}`, `.sl-exam-test-questions li[data-question="${heavy.id}"] .sl-exam-question-weight-field`);
    assert.match(await page.$eval(".sl-exam-test-total-weight", (span) => span.textContent), /\b2\b/, "two questions of weight 1");
    await retype(page, `li[data-question="${heavy.id}"] .sl-exam-question-weight-field`, "3");
    await page.waitForFunction(() => /\b4\b/.test(document.querySelector(".sl-exam-test-total-weight").textContent), { timeout: 10000 });
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.totalWeight.A, 4, "saved as it changed");

    const opened = await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(opened.status, 200, JSON.stringify(opened.json));
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}/questions/${heavy.id}`, { method: "PUT", body: { weight: 1 } })).status, 409, "locked once an attempt has started");
    // The question of weight 1 right, the one of weight 3 left blank.
    const right = database((db) =>
      db
        .prepare(
          `SELECT aq.position, t.token FROM attempt_question aq JOIN test_question q ON q.id = aq.test_question_id
           JOIN test_answer a ON a.test_question_id = q.id AND a.correct = 1 JOIN attempt_token t ON t.attempt_id = aq.attempt_id AND t.test_answer_id = a.id
           WHERE aq.attempt_id = ? AND q.weight = 1`
        )
        .all(writing.attempt)
    );
    assert.equal(
      (await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${right[0].position + 1}`, { method: "PUT", body: { tokens: right.map((row) => row.token) } })).status,
      200
    );
    const result = await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    assert.equal(result.status, 200, JSON.stringify(result.json));
    assert.deepEqual([result.json.score, result.json.questionCount], [1, 4], "the student sees 1/4");
    await fetchAs(teacher, `/exam/api/sittings/${opened.json.id}/end`, { method: "POST" });
  });

  test("a test on paper composed in the browser, group B chosen, weights and lines set, printed, started, graded, and computed in the sheet", async () => {
    const page = teacher.page;
    // Composed in the question browser with the course chosen: on paper, a free-text and a choice question.
    await openPage(page, `/exam/pool?course=${course.id}`, `.sl-exam-pool-questions tr[data-question="${questions[0].id}"]`);
    await page.select(".sl-exam-pool-create select[name=mode]", "paper");
    await page.waitForSelector(`.sl-exam-pool-questions tr[data-question="${freetextId}"] .sl-exam-pool-box`, { timeout: 10000 });
    await click(page, `.sl-exam-pool-questions tr[data-question="${freetextId}"] .sl-exam-pool-box`);
    await click(page, `.sl-exam-pool-questions tr[data-question="${questions[0].id}"] .sl-exam-pool-box`);
    await page.type(".sl-exam-pool-create input[name=name]", "Quickie REST");
    await retype(page, ".sl-exam-pool-create input[name=durationMinutes]", "15");
    await page.select(".sl-exam-pool-create select[name=gradebookKind]", "shorttest");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-pool-create button[type=submit]")]);
    const testId = Number(new URL(page.url()).pathname.split("/").pop());
    paper = (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json;
    assert.deepEqual([paper.kind, paper.paper, paper.gradebookKind], ["offline", true, "shorttest"]);
    assert.deepEqual(paper.questions.map((q) => [q.questionId, q.group]).sort(), [[freetextId, "A"], [questions[0].id, "A"]].sort());

    // Group B: chosen in the browser from the test's page.
    await openPage(page, `/exam/tests/${testId}`, `.sl-exam-test-paper a.sl-exam-paper-choose[data-group="B"]`);
    const headings = () => page.$$eval(".sl-exam-test-paper h2, .sl-exam-test-paper h3", (all) => all.map((heading) => `${heading.tagName}:${heading.textContent}`));
    assert.deepEqual(await headings(), ["H2:Questions"], "one group: the section's heading alone (test-page-and-live-view D4)");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, `.sl-exam-test-paper a.sl-exam-paper-choose[data-group="B"]`)]);
    await page.waitForSelector(`.sl-exam-pool-assembly-target[data-group="B"]`, { timeout: 20000 });
    await page.waitForSelector(`.sl-exam-pool-questions tr[data-question="${questions[1].id}"] .sl-exam-pool-box`, { timeout: 10000 });
    await click(page, `.sl-exam-pool-questions tr[data-question="${questions[1].id}"] .sl-exam-pool-box`);
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-pool-target button[type=submit]")]);
    paper = (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json;
    assert.equal(paper.twoGroups, true);
    await openPage(page, `/exam/tests/${testId}`, `.sl-exam-paper-group[data-group="B"]`);
    assert.deepEqual(await headings(), ["H2:Questions", "H3:Group A", "H3:Group B"], "two groups: a heading each");
    assert.deepEqual(paper.questions.filter((q) => q.group === "B").map((q) => q.questionId), [questions[1].id]);

    // Weight and answer lines on the test's page.
    const free = paper.questions.find((q) => q.questionId === freetextId);
    await openPage(page, `/exam/tests/${testId}`, `.sl-exam-paper-group[data-group="A"] li[data-question="${free.id}"] .sl-exam-question-weight-field`);
    await retype(page, `li[data-question="${free.id}"] .sl-exam-question-weight-field`, "2");
    await page.waitForFunction(() => /\b3\b/.test(document.querySelector('[data-total-group="A"]').textContent), { timeout: 10000 });
    await retype(page, `li[data-question="${free.id}"] .sl-exam-question-lines-field`, "4");
    await eventually(async () => (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json.questions.find((q) => q.id === free.id).answerLines === 4, "the lines are saved");

    // Sheet and solution of group A, from the buttons, in a document without chrome.
    const sheetHref = await page.$eval(`.sl-exam-paper-group[data-group="A"] a.sl-exam-sheet-print`, (a) => a.getAttribute("href"));
    const solutionHref = await page.$eval(`.sl-exam-paper-group[data-group="A"] a.sl-exam-sheet-print-solution`, (a) => a.getAttribute("href"));
    assert.equal(sheetHref, `/exam/tests/${testId}/sheets/A/print`);
    await openPage(page, sheetHref, ".sl-paper-sheet");
    const sheet = await page.evaluate(() => ({
      text: document.querySelector(".sl-paper-sheet").textContent.replace(/\s+/g, " "),
      lines: document.querySelectorAll(".sl-paper-line").length,
      chrome: Boolean(document.querySelector("#topbar, #sidebar, nav, .sl-exam-bar")),
    }));
    assert.match(sheet.text, /Quickie REST/);
    assert.match(sheet.text, /9XPQ/);
    assert.match(sheet.text, /Gruppe A/);
    assert.match(sheet.text, /Gewicht 2/);
    assert.match(sheet.text, /Erkläre den Unterschied zwischen PUT und PATCH/);
    assert.doesNotMatch(sheet.text, /PUT ersetzt die Ressource/, "no model solution on the sheet");
    assert.equal(sheet.lines, 4, "four answer lines");
    assert.equal(sheet.chrome, false);
    await openPage(page, solutionHref, ".sl-paper-solution");
    assert.match(await page.$eval(".sl-paper-sheet", (div) => div.textContent), /PUT ersetzt die Ressource/, "the solution shows the model solution");

    // The sitting with the demo student in group A and the other one in group B, started.
    const planned = await fetchAs(teacher, `/exam/api/tests/${testId}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 10 * 60000).toISOString() } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    sitting = planned.json;
    await openPage(page, `/exam/sittings/${sitting.id}/live`, `.sl-exam-attendance-table tr[data-username="${other}"] .sl-exam-attendance-group[data-group="B"]`);
    await click(page, `.sl-exam-attendance-table tr[data-username="${other}"] .sl-exam-attendance-group[data-group="B"]`);
    await page.waitForSelector(`.sl-exam-attendance-table tr[data-username="${other}"][data-group="B"]`, { timeout: 10000 });
    assert.ok(await page.$(`.sl-exam-live-sheets .sl-exam-sheet-prints[data-group="B"]`), "the sitting's page prints both groups' sheets");
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/start`, { method: "POST" })).status, 200);

    // The student's Exams page: the test with its time, no question.
    await openPage(student.page, "/exam/my", `[data-sitting="${sitting.id}"]`);
    const shown = await student.page.$eval("#markdown-content", (content) => content.textContent);
    assert.match(shown, /Quickie REST/);
    assert.doesNotMatch(shown, /PUT und PATCH|PUT ersetzt/, "no question reaches the student");
    const fetched = await fetchAs(student, `/exam/tests/${testId}/sheets/A/print`);
    assert.ok(fetched.status !== 200 || fetched.servedFrom !== `/exam/tests/${testId}/sheets/A/print`, "the sheet is not served to a student");

    // The correction table: both rows graded.
    await openPage(page, `/exam/tests/${testId}`, ".sl-exam-correction-table input.sl-exam-grade-cell");
    const username = student.username.toLowerCase();
    const fields = await page.$$eval(".sl-exam-correction-table tbody tr", (rows) => rows.map((row) => [row.dataset.username, row.querySelectorAll("input").length]));
    assert.deepEqual(fields.sort(), [[other, 1], [username, 2]].sort(), "a row per student with their group's questions");
    const grade = async (user, index, value) => {
      await retype(page, `.sl-exam-correction-table tr[data-username="${user}"] input.sl-exam-grade-cell[data-col="${index}"]`, value);
    };
    const choice = paper.questions.find((q) => q.questionId === questions[0].id);
    const freeCol = paper.questions.filter((q) => q.group === "A").findIndex((q) => q.id === free.id);
    await grade(username, freeCol, "1");
    await grade(username, 1 - freeCol, "5");
    await grade(other, 0, "2");
    // (2 × 94 % + 25 %) / 3 = 71 %; group B: 81.5 %.
    await page.waitForFunction(
      (user) => /71/.test(document.querySelector(`.sl-exam-correction-table tr[data-username="${user}"] .sl-exam-correction-result`).textContent),
      { timeout: 10000 },
      username
    );
    assert.ok(choice, "the choice question is graded with a grade too");

    // The sheet's column: computed and read-only.
    const sheetView = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${new Date().toISOString().slice(0, 10) >= "2027-02-15" ? "ss" : "ws"}`)).json;
    const column = sheetView.columns.find((candidate) => candidate.testId === testId);
    assert.deepEqual([column.paper, column.readOnly], [true, true]);
    const own = sheetView.students.find((row) => row.username === username).results[column.id];
    assert.ok(Math.abs(own.value - 0.71) < 1e-9, `the field holds 71 %, not ${own.value}`);
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column.id}/results/${username}`, { method: "PUT", body: { percent: 10 } })).status, 409, "the field takes no typed result");
    await openPage(page, `/exam/courses/${course.id}/gradebook`, `.sl-exam-sheet td[data-column="${column.id}"][data-student="${username}"]`);
    assert.equal(await page.$(`.sl-exam-sheet input.sl-exam-cell[data-assessment="${column.id}"]`), null, "no field to type into");
    const paperCell = await page.$eval(`.sl-exam-sheet td[data-column="${column.id}"][data-student="${username}"]`, (td) => ({ text: td.textContent, title: td.querySelector(".sl-exam-online-text")?.title ?? td.title }));
    assert.match(paperCell.text, /^[1-5]$/, `the cell shows the grade, not ${paperCell.text}`);
    assert.match(paperCell.title, /71/, "the percentage on hover");

    // The student's result, once the test is released (offline-test-grade-release).
    assert.equal(JSON.stringify((await fetchAs(student, "/exam/api/my/results")).json).includes("Quickie REST"), false, "not before the release");
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${testId}/release`, { method: "PUT" })).status, 200);
    const results = (await fetchAs(student, "/exam/api/my/results")).json;
    assert.ok(JSON.stringify(results).includes("Quickie REST"), "the student's results show the test");
  });
});

describe("choosing the pool's questions by teaching unit", () => {
  let teacher;
  let course;
  // Two units below one topic: the first with two choice questions, a free-text and a retired one, the second with two.
  let topicId;
  let units;
  let ids;

  const rowOf = (id) => `.sl-exam-pool-questions tr[data-question="${id}"]`;

  /** What the browser shows of the choice: the listed and the chosen rows, the button and the count. */
  const state = () =>
    teacher.page.evaluate(() => {
      const idsOf = (selector) => [...document.querySelectorAll(selector)].map((row) => Number(row.dataset.question));
      const bulk = document.querySelector(".sl-exam-pool-bulk");
      return {
        listed: idsOf(".sl-exam-pool-questions tbody tr"),
        chosen: idsOf(".sl-exam-pool-questions tbody tr.is-chosen"),
        bulk: bulk && { text: bulk.textContent, disabled: bulk.disabled },
        count: Number(/^\d+/.exec(document.querySelector(".sl-exam-pool-count")?.textContent ?? "")?.[0] ?? 0),
      };
    }).then(async (seen) => ({ ...seen, view: await poolView(teacher.page) }));

  /** Waits until the list shows exactly the questions `expected`, in that order. */
  const listed = (expected) =>
    teacher.page.waitForFunction(
      (wanted) => JSON.stringify([...document.querySelectorAll(".sl-exam-pool-questions tbody tr")].map((row) => Number(row.dataset.question))) === wanted,
      { timeout: 10000 },
      JSON.stringify(expected)
    );

  const chooseCategory = (id) => click(teacher.page, `.sl-exam-pool-category[data-category="${id}"]`);
  const bulk = () => click(teacher.page, ".sl-exam-pool-bulk");
  const onlyChosen = () => poolView(teacher.page, "chosen");

  /** Replaces the search's text; the list follows after its short delay. */
  async function search(text) {
    await teacher.page.$eval(
      ".sl-exam-pool-search",
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      },
      text
    );
  }

  const open = (query = "") => openPage(teacher.page, `/exam/pool?category=${topicId}${query}`, rowOf(ids.a1));

  before(async () => {
    teacher = await sharedSession("teacher");
    await setPreferences(teacher, {});
    const { year } = await examFixture(teacher);
    const klass = await createClassFor(teacher, year.id, { name: "9XPU", students: [] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "WMC", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
    const category = async (parentId, name) => {
      const answer = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId, nameDe: name, nameEn: name } });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      return answer.json.id;
    };
    topicId = await category(null, "Unit checks");
    units = { a: await category(topicId, "(01) First"), b: await category(topicId, "(02) Second") };
    const question = async (categoryId, name, overrides = {}) => {
      const answer = await fetchAs(teacher, "/exam/api/pool/questions", {
        method: "POST",
        body: {
          categoryId,
          type: "multichoice",
          nameDe: name,
          nameEn: name,
          textDe: "<p>Was ist richtig?</p>",
          textEn: "<p>What is right?</p>",
          answers: [
            { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
            { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
          ],
          ...overrides,
        },
      });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      return answer.json.question.id;
    };
    ids = {};
    // The second unit's first, so the order of creation is not the tree's.
    ids.b1 = await question(units.b, "Unit b1");
    ids.b2 = await question(units.b, "Unit b2");
    ids.a1 = await question(units.a, "Unit a1");
    ids.a2 = await question(units.a, "Unit a2", { type: "multichoiceset" });
    ids.free = await question(units.a, "Unit free", { type: "freetext", answers: [], solutionDe: "<p>So.</p>", solutionEn: "<p>So.</p>" });
    ids.retired = await question(units.a, "Unit retired");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${ids.retired}/retire`, { method: "POST" })).status, 200);
  });

  after(async () => {
    // The pool is left as it was found.
    for (const test of (await fetchAs(teacher, `/exam/api/tests?course=${course.id}`)).json.groups[0].tests) await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
    for (const id of Object.values(ids)) await fetchAs(teacher, `/exam/api/pool/questions/${id}`, { method: "DELETE" });
    for (const id of [units.a, units.b, topicId]) await fetchAs(teacher, `/exam/api/pool/categories/${id}`, { method: "DELETE" });
  });

  test("without a course nothing is offered for choosing", async () => {
    await open();
    const seen = await state();
    assert.deepEqual([seen.bulk, seen.view], [null, null]);
  });

  test("all displayed questions are added and removed: a category, a second one, a search, a type, with retired ones shown", async () => {
    await open(`&course=${course.id}`);
    await listed([ids.a1, ids.a2, ids.free, ids.b1, ids.b2]);
    await chooseCategory(units.b);
    await listed([ids.b1, ids.b2]);
    assert.deepEqual((await state()).bulk, { text: "Add all displayed (2)", disabled: false });
    await bulk();
    let seen = await state();
    assert.deepEqual([seen.chosen, seen.count, seen.bulk.text], [[ids.b1, ids.b2], 2, "Remove all displayed (2)"]);

    // The first unit: the free-text and the retired question are not counted and not chosen.
    await chooseCategory(units.a);
    await listed([ids.a1, ids.a2, ids.free]);
    await click(teacher.page, ".sl-exam-pool-retired-box");
    await listed([ids.a1, ids.a2, ids.free, ids.retired]);
    assert.equal((await state()).bulk.text, "Add all displayed (2)");
    await bulk();
    seen = await state();
    assert.deepEqual([seen.chosen, seen.count], [[ids.a1, ids.a2], 4]);

    // One taken out: the button adds just that one again. Then all of the unit go, the other unit's stay.
    await click(teacher.page, `${rowOf(ids.a1)} .sl-exam-pool-box`);
    assert.equal((await state()).bulk.text, "Add all displayed (1)");
    await bulk();
    await bulk();
    seen = await state();
    assert.deepEqual([seen.chosen, seen.count, seen.bulk.text], [[], 2, "Add all displayed (2)"]);

    // Narrowed by type, then by a search.
    await teacher.page.select(".sl-exam-pool-type", "multichoiceset");
    await listed([ids.a2]);
    assert.equal((await state()).bulk.text, "Add all displayed (1)");
    await teacher.page.select(".sl-exam-pool-type", "freetext");
    await listed([ids.free]);
    assert.deepEqual((await state()).bulk, { text: "Add all displayed (0)", disabled: true });
    await teacher.page.select(".sl-exam-pool-type", "");
    await search("unit a1");
    await listed([ids.a1]);
    await bulk();
    assert.equal((await state()).count, 3);

    // The test holds them in the order they were added.
    await teacher.page.type(".sl-exam-pool-create input[name=name]", "Units");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-pool-create button[type=submit]")]);
    const testId = Number(new URL(teacher.page.url()).pathname.split("/").pop());
    const stored = (await fetchAs(teacher, `/exam/api/tests/${testId}`)).json;
    assert.deepEqual(stored.questions.map((question) => question.questionId), [ids.b1, ids.b2, ids.a1]);
  });

  test("on paper free-text questions are added too, and for a group the button works the same", async () => {
    await open(`&course=${course.id}`);
    await chooseCategory(units.a);
    await listed([ids.a1, ids.a2, ids.free]);
    await teacher.page.select(".sl-exam-pool-create select[name=mode]", "paper");
    await teacher.page.waitForSelector(`${rowOf(ids.free)} .sl-exam-pool-box`, { timeout: 10000 });
    assert.equal((await state()).bulk.text, "Add all displayed (3)");
    await bulk();
    assert.deepEqual((await state()).chosen, [ids.a1, ids.a2, ids.free]);
    await teacher.page.select(".sl-exam-pool-create select[name=mode]", "online");
    await teacher.page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, `${rowOf(ids.free)} .sl-exam-pool-box`);
    const seen = await state();
    assert.deepEqual([seen.count, seen.bulk.text], [2, "Remove all displayed (2)"], "back online the free-text question is out");

    const paper = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "Units on paper", durationMinutes: 15, gradebookKind: "shorttest", questionIds: [ids.a1] },
    });
    assert.equal(paper.status, 200, JSON.stringify(paper.json));
    await open(`&course=${course.id}&test=${paper.json.id}&group=A`);
    await chooseCategory(units.a);
    await listed([ids.a1, ids.a2, ids.free]);
    assert.equal((await state()).bulk.text, "Add all displayed (2)", "the one the group holds is not counted");
    await bulk();
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-pool-target button[type=submit]")]);
    const stored = (await fetchAs(teacher, `/exam/api/tests/${paper.json.id}`)).json;
    assert.deepEqual(stored.questions.map((question) => question.questionId), [ids.a1, ids.a2, ids.free]);
  });

  test("only the chosen questions are shown across categories, until a category or a search leaves the view", async () => {
    await open(`&course=${course.id}`);
    await click(teacher.page, `${rowOf(ids.b2)} .sl-exam-pool-box`);
    await click(teacher.page, `${rowOf(ids.a1)} .sl-exam-pool-box`);
    await chooseCategory(units.b);
    await listed([ids.b1, ids.b2]);
    await onlyChosen();
    await listed([ids.a1, ids.b2]);

    // Unchosen here, the row stays and can be chosen again.
    await click(teacher.page, `${rowOf(ids.a1)} .sl-exam-pool-box`);
    let seen = await state();
    assert.deepEqual([seen.listed, seen.chosen, seen.count], [[ids.a1, ids.b2], [ids.b2], 1]);
    await click(teacher.page, `${rowOf(ids.a1)} .sl-exam-pool-box`);

    await chooseCategory(units.a);
    await listed([ids.a1, ids.a2, ids.free]);
    seen = await state();
    assert.deepEqual([seen.view, seen.chosen, seen.count], ["all", [ids.a1], 2], "the choice is unchanged");

    await onlyChosen();
    await listed([ids.a1, ids.b2]);
    await search("unit a2");
    await listed([ids.a2]);
    seen = await state();
    assert.deepEqual([seen.view, seen.count], ["all", 2]);
  });

  test("a question the class already had says so in its row and can still be chosen", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Repetition", questionIds: [ids.b2] } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("DELETE FROM question_usage WHERE question_id IN (?, ?) AND test_id <> ?").run(ids.b1, ids.b2, created.json.id);
      db.prepare("UPDATE question_usage SET used_on = '2026-11-09' WHERE test_id = ?").run(created.json.id);
    } finally {
      db.close();
    }
    await open(`&course=${course.id}`);
    const note = async (id) => (await poolRow(teacher.page, id)).marks.classHad;
    const had = await note(ids.b2);
    assert.match(had.text, /^9XPU \S+$/, "the mark names the class and the day");
    assert.match(had.title, /^The class 9XPU had this question on .*2026\.$/, "its tooltip says it in full");
    assert.equal(await note(ids.b1), null);
    await click(teacher.page, `${rowOf(ids.b2)} .sl-exam-pool-box`);
    assert.deepEqual((await state()).chosen, [ids.b2]);
  });
});

describe("the pool in two lines, its switch and its preview, and the editor's one toolbar", () => {
  let teacher;
  let course;
  // Web > HTTP und REST > Caching, and Web > Viele with 22 questions.
  let categories;
  let ids;
  let many;
  let tests;

  const rowOf = (id) => `.sl-exam-pool-questions tr[data-question="${id}"]`;
  const rows = ".sl-exam-pool-questions tbody tr[data-question]";
  const chooseCategory = (id) => click(teacher.page, `.sl-exam-pool-category[data-category="${id}"]`);

  /** Waits until the list shows exactly the questions `expected`, in any order. */
  const listed = (expected) =>
    teacher.page.waitForFunction(
      (selector, wanted) => JSON.stringify([...document.querySelectorAll(selector)].map((row) => Number(row.dataset.question)).sort((a, b) => a - b)) === wanted,
      { timeout: 10000 },
      rows,
      JSON.stringify([...expected].sort((a, b) => a - b))
    );

  /** The rows chosen for the test. */
  const chosenRows = () => teacher.page.$$eval(`${rows}.is-chosen`, (trs) => trs.map((tr) => Number(tr.dataset.question)).sort((a, b) => a - b));

  /** Replaces the search's text; the list follows after its short delay. */
  const search = (text) =>
    teacher.page.$eval(
      ".sl-exam-pool-search",
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("input", { bubbles: true }));
      },
      text
    );

  /** Runs `work` with the page at `viewport`, then sets the viewport back. */
  async function at(viewport, work) {
    const page = teacher.page;
    const before = page.viewport();
    await page.setViewport(viewport);
    try {
      return await work(page);
    } finally {
      await page.setViewport(before);
    }
  }

  /** The question the focus is in, by its row. */
  const focusedRow = () => teacher.page.evaluate(() => Number(document.activeElement?.closest("tr[data-question]")?.dataset.question ?? 0));

  /** Whether the preview is open over the list. */
  const previewOpen = () => teacher.page.$eval(poolPreview, (preview) => preview.dataset.open === "true" && getComputedStyle(preview).display !== "none");

  before(async () => {
    teacher = await sharedSession("teacher");
    await setPreferences(teacher, {});
    ({ course } = await examFixture(teacher));
    const category = async (parentId, nameDe, nameEn) => {
      const answer = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId, nameDe, nameEn } });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      return answer.json.id;
    };
    const question = async (categoryId, name, overrides = {}) => {
      const answer = await fetchAs(teacher, "/exam/api/pool/questions", {
        method: "POST",
        body: {
          categoryId,
          type: "multichoice",
          nameDe: name,
          nameEn: `${name} (en)`,
          textDe: `<p>Was gilt für ${name}? Ein langer Text, der weit über eine Zeile hinausgeht, damit die Liste ihn am Ende der Zeile abschneidet und nichts umbricht.</p>`,
          textEn: `<p>What holds for ${name}?</p>`,
          answers: [
            { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
            { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
          ],
          ...overrides,
        },
      });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      return answer.json.question.id;
    };
    const web = await category(null, "Web", "Web");
    const rest = await category(web, "HTTP und REST", "HTTP and REST");
    categories = { web, rest, caching: await category(rest, "Caching", "Caching"), many: await category(web, "Viele", "Many"), short: await category(web, "Kurz", "Short") };
    ids = {};
    ids.cache = await question(categories.caching, "Cache-Control");
    ids.etag = await question(categories.caching, "ETag", { type: "multichoiceset" });
    ids.free = await question(categories.caching, "Freitext Caching", { type: "freetext", answers: [], solutionDe: "<p>So.</p>", solutionEn: "<p>So.</p>" });
    ids.four = await question(categories.caching, "Vier Antworten", {
      answers: [
        { textDe: "<p>eins</p>", textEn: "<p>one</p>", correct: true },
        { textDe: "<p>zwei</p>", textEn: "<p>two</p>", correct: false },
        { textDe: "<p>drei</p>", textEn: "<p>three</p>", correct: false },
        { textDe: "<p>vier</p>", textEn: "<p>four</p>", correct: false },
      ],
    });
    ids.retired = await question(categories.caching, "Ausgemustert");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${ids.retired}/retire`, { method: "POST" })).status, 200);
    ids.unreviewed = await question(categories.caching, "Ungeprüft");
    ids.put = await question(categories.rest, "PUT idempotent");
    ids.web = await question(categories.web, "Web allgemein");
    // A category with one short question: nothing in its row is wide.
    ids.short = await question(categories.short, "Thr", { textDe: "<p>Was?</p>", textEn: "<p>What?</p>" });
    many = [];
    for (let index = 1; index <= 22; index++) many.push(await question(categories.many, `Viele ${String(index).padStart(2, "0")}`));
    // The class had Cache-Control on a day of November.
    const had = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Pool lines: had", questionIds: [ids.cache] } });
    assert.equal(had.status, 200, JSON.stringify(had.json));
    tests = [had.json.id];
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE question_usage SET used_on = '2026-11-09' WHERE test_id = ?").run(had.json.id);
      db.prepare("UPDATE question SET unreviewed = 1 WHERE id = ?").run(ids.unreviewed);
    } finally {
      db.close();
    }
  });

  after(async () => {
    // The pool is left as it was found.
    for (const id of tests) await fetchAs(teacher, `/exam/api/tests/${id}`, { method: "DELETE" });
    for (const id of [...Object.values(ids), ...many]) await fetchAs(teacher, `/exam/api/pool/questions/${id}`, { method: "DELETE" });
    for (const id of [categories.caching, categories.rest, categories.many, categories.short, categories.web]) await fetchAs(teacher, `/exam/api/pool/categories/${id}`, { method: "DELETE" });
  });

  test("each question takes two lines: its name with a type mark and its marks, then its text; the path only without a chosen category", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool?category=${categories.caching}&course=${course.id}`, rowOf(ids.cache));
    await click(page, ".sl-exam-pool-retired-box");
    await page.waitForSelector(rowOf(ids.retired), { timeout: 10000 });
    const by = Object.fromEntries((await poolRows(page)).map((row) => [row.id, row]));
    assert.deepEqual(by[ids.cache].type, { text: "SC", title: "One correct answer" });
    assert.deepEqual(by[ids.etag].type, { text: "MC", title: "Several correct answers" });
    assert.deepEqual(by[ids.free].type, { text: "Text", title: "Free text" });
    assert.deepEqual(by[ids.free].marks.paperOnly, { text: "paper only", title: "Online tests cannot hold free-text questions." });
    assert.equal(by[ids.cache].marks.paperOnly, null, "a choice question goes online");
    assert.match(by[ids.cache].marks.classHad.text, /^9XGB \S+$/, "the class and the day");
    assert.match(by[ids.cache].marks.classHad.title, /^The class 9XGB had this question on .*2026\.$/);
    assert.equal(by[ids.etag].marks.classHad, null);
    assert.deepEqual(by[ids.unreviewed].marks.unreviewed, { text: "not reviewed", title: "Imported from a file and not reviewed yet" });
    assert.deepEqual(by[ids.retired].marks.retired, { text: "retired", title: "Retired: no new test takes it" });
    assert.equal(by[ids.cache].marks.retired, null);
    for (const row of Object.values(by)) assert.equal(row.path, null, `${row.name}: no path while a category is chosen`);
    assert.match(by[ids.cache].excerpt, /^Was gilt für Cache-Control\?/);
    // A mark whose tooltip adds a fact takes the focus; the type says its full name to a screen reader.
    assert.deepEqual(
      await page.$eval(rowOf(ids.cache), (tr) => [tr.querySelector('[data-mark="class-had"]').tabIndex, tr.querySelector('[data-mark="type"]').getAttribute("aria-label")]),
      [0, "One correct answer"]
    );
    // Every row is two lines high at most, each line cut rather than wrapped.
    const lines = await page.$$eval(rows, (trs) =>
      trs.map((tr) => {
        const cell = tr.querySelector(".sl-exam-pool-cell");
        const line = parseFloat(getComputedStyle(cell).lineHeight);
        const height = (selector) => tr.querySelector(selector).getBoundingClientRect().height;
        return { name: tr.querySelector(".sl-exam-pool-name").textContent, line, first: height(".sl-exam-pool-line1"), second: height(".sl-exam-pool-line2"), row: tr.getBoundingClientRect().height, cut: tr.querySelector(".sl-exam-pool-line2").scrollWidth > tr.querySelector(".sl-exam-pool-line2").clientWidth };
      })
    );
    for (const row of lines) {
      assert.ok(row.first < 1.5 * row.line && row.second < 1.5 * row.line, `${row.name}: one line each: ${JSON.stringify(row)}`);
      assert.ok(row.row < 3 * row.line, `${row.name}: two lines high: ${JSON.stringify(row)}`);
    }
    assert.ok(lines.some((row) => row.cut), "the long text is cut at the line's end");

    // Searching the whole pool, each row names its category before its text.
    await openPage(page, "/exam/pool", rows);
    await search("Cache-Control");
    await listed([ids.cache]);
    const found = await poolRow(page, ids.cache);
    assert.equal(found.path, "Web / HTTP und REST / Caching");
    assert.ok(found.line2.startsWith("Web / HTTP und REST / Caching · Was gilt für Cache-Control?"), found.line2);
  });

  test("the list's table spans the whole list, also with one short question on a wide screen, and the heads of the counts break rather than widen them", async () => {
    await at({ width: 1920, height: 1000 }, async (page) => {
      for (const route of [`/exam/pool?category=${categories.short}&course=${course.id}`, `/exam/pool?category=${categories.short}`, `/exam/pool?course=${course.id}`]) {
        await openPage(page, route, rows);
        const measured = await page.evaluate(() => {
          const list = document.querySelector(".sl-exam-pool-scroll");
          const table = document.querySelector(".sl-exam-pool-questions");
          const cell = table.querySelector("tbody .sl-exam-pool-cell");
          const uses = [...table.querySelectorAll("thead th.sl-exam-pool-use")].map((th) => Math.round(th.getBoundingClientRect().width));
          return { list: list.clientWidth, table: Math.round(table.getBoundingClientRect().width), cell: Math.round(cell.getBoundingClientRect().width), uses };
        });
        assert.ok(Math.abs(measured.table - measured.list) <= 2, `${route}: the table is as wide as the list: ${JSON.stringify(measured)}`);
        assert.ok(measured.cell >= measured.table / 2, `${route}: the question takes most of the row: ${JSON.stringify(measured)}`);
      }
      // In German "Zuletzt verwendet" breaks onto two lines; the column is no wider than its date.
      await setPreferences(teacher, { lang: "de" });
      try {
        await openPage(page, `/exam/pool?category=${categories.short}`, rows);
        const widths = await page.evaluate(() => [...document.querySelectorAll(".sl-exam-pool-questions thead th.sl-exam-pool-use")].map((th) => Math.round(th.getBoundingClientRect().width)));
        assert.ok(widths.every((width) => width <= 120), `the count and date columns stay narrow: ${JSON.stringify(widths)}`);
      } finally {
        await setPreferences(teacher, {});
      }
    });
  });

  test("the switch counts the choice, shows the chosen across three categories, and a category sets it back; Show retired filters apart from it", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool?category=${categories.caching}&course=${course.id}`, rowOf(ids.cache));
    assert.deepEqual([await poolView(page), await poolViewLabel(page)], ["all", "Chosen (0)"]);
    await click(page, `${rowOf(ids.cache)} .sl-exam-pool-box`);
    await click(page, `${rowOf(ids.etag)} .sl-exam-pool-box`);
    await chooseCategory(categories.rest);
    await page.waitForSelector(rowOf(ids.put), { timeout: 10000 });
    await click(page, `${rowOf(ids.put)} .sl-exam-pool-box`);
    await chooseCategory(categories.web);
    await page.waitForSelector(rowOf(ids.web), { timeout: 10000 });
    await click(page, `${rowOf(ids.web)} .sl-exam-pool-box`);
    assert.equal(await poolViewLabel(page), "Chosen (4)", "the switch counts four");
    // A switch of pressed buttons at the list, the filters a group of boxes of their own.
    assert.deepEqual(
      await page.evaluate(() => [
        document.querySelector(".sl-exam-pool-view").getAttribute("role"),
        document.querySelector(".sl-exam-pool-view").closest(".sl-exam-pool-filters") === null,
        document.querySelector(".sl-exam-pool-filters .sl-exam-pool-retired-box")?.type ?? null,
      ]),
      ["group", true, "checkbox"]
    );

    await poolView(page, "chosen");
    await listed([ids.cache, ids.etag, ids.put, ids.web]);

    await chooseCategory(categories.caching);
    await page.waitForSelector(rowOf(ids.four), { timeout: 10000 });
    assert.deepEqual([await poolView(page), await poolViewLabel(page)], ["all", "Chosen (4)"], "back on all, the choice unchanged");
    assert.deepEqual(await chosenRows(), [ids.cache, ids.etag].sort((a, b) => a - b));

    // Show retired lists the retired question; the chosen view does not, and back on all it is listed again.
    await click(page, ".sl-exam-pool-retired-box");
    await page.waitForSelector(rowOf(ids.retired), { timeout: 10000 });
    assert.equal(await poolView(page), "all");
    await poolView(page, "chosen");
    await listed([ids.cache, ids.etag, ids.put, ids.web]);
    await poolView(page, "all");
    await page.waitForSelector(rowOf(ids.retired), { timeout: 10000 });
    assert.equal(await page.$eval(".sl-exam-pool-retired-box", (box) => box.checked), true, "the filter is still on");
  });

  test("at 1100 px the preview lies over the list and gives the focus back; with a course the row and its name choose and the row's button previews; at 1440 px it stands beside", async () => {
    await at({ width: 1100, height: 900 }, async (page) => {
      await openPage(page, `/exam/pool?category=${categories.caching}`, rowOf(ids.cache));
      const box = (selector) => page.$eval(selector, (element) => { const b = element.getBoundingClientRect(); return { left: Math.round(b.left), right: Math.round(b.right), width: Math.round(b.width) }; });
      const list = await box(".sl-exam-pool-list");
      assert.equal(await previewOpen(), false, "closed until a question is shown");
      await openPreview(page, "Cache-Control");
      assert.equal(await previewOpen(), true);
      assert.deepEqual(await box(".sl-exam-pool-list"), list, "the list keeps its width");
      const preview = await box(poolPreview);
      assert.ok(preview.left < list.right, `the preview lies over the list: ${JSON.stringify({ preview, list })}`);
      assert.equal(await page.$eval(poolPreview, (element) => getComputedStyle(element).position), "fixed");
      const close = await page.$eval(".sl-exam-pool-preview-close", (button) => { const b = button.getBoundingClientRect(); return [Math.round(b.width) >= 24 && Math.round(b.height) >= 24, document.activeElement === button]; });
      assert.deepEqual(close, [true, true], "a close button of at least 24 px takes the focus");
      await closePreview(page);
      assert.equal(await focusedRow(), ids.cache, "the close button gives the focus back to the row");
      await openPreview(page, "ETag");
      await closePreview(page, { key: true });
      assert.equal(await focusedRow(), ids.etag, "Escape too");

      await openPage(page, `/exam/pool?category=${categories.caching}&course=${course.id}`, rowOf(ids.cache));
      await click(page, `${rowOf(ids.etag)} .sl-exam-pool-line2`);
      assert.deepEqual(await chosenRows(), [ids.etag], "a click on the row chooses");
      assert.equal(await previewOpen(), false, "and opens no preview");
      await click(page, `${rowOf(ids.cache)} .sl-exam-pool-name`);
      assert.deepEqual(await chosenRows(), [ids.cache, ids.etag].sort((a, b) => a - b), "the name chooses too");
      assert.equal(await previewOpen(), false, "and opens no preview either");
      await openPreview(page, "ETag");
      assert.deepEqual(await chosenRows(), [ids.cache, ids.etag].sort((a, b) => a - b), "the row's button previews without choosing");
      await closePreview(page);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("sl-exam-pool-open-button")), true, "the focus is back on the button that opened it");

      // Chosen over the list, then the window widened: the preview beside the list shows the question clicked last.
      await click(page, `${rowOf(ids.cache)} .sl-exam-pool-line2`);
      await page.setViewport({ width: 1440, height: 900 });
      await page.waitForFunction(
        (selector) => document.querySelector(selector)?.querySelector(".sl-exam-pool-question h2")?.textContent === "Cache-Control",
        { timeout: 10000 },
        poolPreview
      );
      // Narrowed again, the preview does not lie over the list on its own.
      await page.setViewport({ width: 1100, height: 900 });
      await page.waitForFunction(() => getComputedStyle(document.querySelector(".sl-exam-pool-preview")).display === "none", { timeout: 5000 });
    });
    await at({ width: 1440, height: 900 }, async (page) => {
      await openPage(page, `/exam/pool?category=${categories.caching}`, rowOf(ids.cache));
      await openPreview(page, "Cache-Control");
      const placed = await page.evaluate(() => {
        const preview = document.querySelector(".sl-exam-pool-preview");
        return {
          beside: preview.getBoundingClientRect().left >= document.querySelector(".sl-exam-pool-list").getBoundingClientRect().right,
          position: getComputedStyle(preview).position,
          close: getComputedStyle(document.querySelector(".sl-exam-pool-preview-close")).display,
        };
      });
      assert.deepEqual(placed, { beside: true, position: "sticky", close: "none" });
    });
  });

  test("the editor shows one toolbar, at the field with the cursor, moves nothing, inserts an image there, and names the category by its path", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool/questions/${ids.four}`, ".sl-exam-editor sl-rich-text .sl-rich-text-area");
    const shown = () =>
      page.$$eval(".sl-rich-text-toolbar", (bars) =>
        bars.filter((bar) => { const b = bar.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(bar).visibility === "visible"; }).map((bar) => bar.closest("sl-rich-text").getAttribute("aria-label"))
      );
    const tops = () => page.$$eval("sl-rich-text", (fields) => fields.map((field) => Math.round(field.getBoundingClientRect().top + scrollY)));
    assert.equal(await page.$$eval(".sl-exam-editor-answer", (answers) => answers.length), 4);
    assert.deepEqual(await shown(), [], "no toolbar without the focus in a field");
    const before = await tops();
    const field = '.sl-exam-editor-answer[data-answer="2"] .sl-exam-editor-en';
    const label = await page.$eval(`${field} sl-rich-text`, (element) => element.getAttribute("aria-label"));
    await click(page, `${field} .sl-rich-text-area`);
    assert.deepEqual(await shown(), [label], "one toolbar, at the field with the cursor");
    assert.deepEqual(await tops(), before, "no field has moved");

    // By keyboard: Tab from the German answer lands in the English one, Shift+Tab reaches its toolbar.
    await page.focus('.sl-exam-editor-answer[data-answer="2"] .sl-exam-editor-de .sl-rich-text-area');
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.classList.contains("sl-rich-text-area") && document.activeElement.closest("sl-rich-text").getAttribute("aria-label")), label, "Tab skips the hidden toolbar");
    await page.keyboard.down("Shift");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Shift");
    assert.equal(await page.evaluate(() => `${document.activeElement.dataset.action}:${document.activeElement.closest("sl-rich-text")?.getAttribute("aria-label")}`), `image:${label}`, "Shift+Tab reaches the toolbar");
    assert.deepEqual(await shown(), [label]);
    await page.focus("input[name=nameDe]");
    assert.deepEqual(await shown(), [], "gone once the focus leaves the field");

    // The toolbar's image button: the image lands in that field, and the toolbar is back.
    const dir = mkdtempSync(path.join(os.tmpdir(), "safelearn-toolbar-upload-"));
    try {
      writeFileSync(path.join(dir, "toolbar.png"), Buffer.from(pixel, "base64"));
      await click(page, `${field} .sl-rich-text-area`);
      const [chooser] = await Promise.all([page.waitForFileChooser({ timeout: 10000 }), click(page, `${field} button[data-action=image]`)]);
      await chooser.accept([path.join(dir, "toolbar.png")]);
      await page.waitForFunction((selector) => document.querySelector(`${selector} .sl-rich-text-area img`), { timeout: 10000 }, field);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    assert.equal(await page.$$eval(".sl-exam-editor .sl-rich-text-area img", (images) => images.length), 1, "in that field only");
    assert.deepEqual(await shown(), [label], "its toolbar shows again");

    // The category by its German path, the English one as the tooltip, in the tree's order.
    const category = await page.$eval("select[name=categoryId]", (select) => ({
      shown: select.selectedOptions[0].textContent,
      title: select.title,
      order: [...select.options].map((option) => option.textContent).filter((text) => text === "Web" || text.startsWith("Web / ")),
    }));
    assert.deepEqual(category, {
      shown: "Web / HTTP und REST / Caching",
      title: "Web / HTTP and REST / Caching",
      order: ["Web", "Web / HTTP und REST", "Web / HTTP und REST / Caching", "Web / Viele", "Web / Kurz"],
    });
  });

  test("at 1440×900 with the sidebar folded the pool shows at least ten questions of a category of 22, without paths, and at least eight with a course", async () => {
    await at({ width: 1440, height: 900 }, async (page) => {
      const visible = () =>
        page.evaluate((selector) => {
          const table = document.querySelector(".sl-exam-pool-questions");
          const frame = document.querySelector(".sl-exam-pool-scroll").getBoundingClientRect();
          const top = Math.max(table.tHead.getBoundingClientRect().bottom, frame.top);
          const bottom = Math.min(frame.bottom, innerHeight);
          const trs = [...document.querySelectorAll(selector)];
          return {
            folded: document.querySelector("#wrapper")?.classList.contains("sl-sidebar-folded") === true,
            listed: trs.length,
            visible: trs.filter((tr) => { const b = tr.getBoundingClientRect(); return b.top >= top - 1 && b.bottom <= bottom + 1; }).length,
            paths: trs.filter((tr) => tr.querySelector(".sl-exam-pool-path")).length,
          };
        }, rows);
      await openPage(page, `/exam/pool?category=${categories.many}`, rowOf(many[0]));
      const alone = await visible();
      assert.deepEqual([alone.folded, alone.listed, alone.paths], [true, 22, 0]);
      assert.ok(alone.visible >= 10, `${alone.visible} questions without scrolling`);
      await openPage(page, `/exam/pool?category=${categories.many}&course=${course.id}`, rowOf(many[0]));
      const assembling = await visible();
      console.log(`[pool] at 1440×900: ${alone.visible} questions visible without a course, ${assembling.visible} with one`);
      assert.ok(assembling.visible >= 8, `${assembling.visible} questions without scrolling while a test is assembled`);
    });
  });
});

describe("students' photos", () => {
  const other = "ph-other-student";
  let student;
  let teacher;
  let admin;
  let course;
  let sitting;
  let testId;
  let scratch;
  let classId;
  let yearId;

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    // The demo account holding `student-images`, and an admin (docs-development.md).
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await setPreferences(session, {});
    scratch = mkdtempSync(path.join(os.tmpdir(), "safelearn-photos-"));
    const fixture = await examFixture(teacher);
    yearId = fixture.year.id;
    const klass = await createClassFor(teacher, fixture.year.id, { name: "9XPH", students: [student.username, other] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    classId = klass.json.id;
    const created = await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "POS", language: "de" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    course = created.json;
    const paper = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, {
      method: "POST",
      body: { name: "Photo quickie", durationMinutes: 15, gradebookKind: "shorttest", questionIds: [fixture.questions[0].id] },
    });
    assert.equal(paper.status, 200, JSON.stringify(paper.json));
    testId = paper.json.id;
    const planned = await fetchAs(teacher, `/exam/api/tests/${testId}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 10 * 60000).toISOString() } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    sitting = planned.json;
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/start`, { method: "POST" })).status, 200);
  });

  after(async () => {
    if (sitting) await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
    // The run's database is shared by every group: no photo stays behind.
    const held = await fetchAs(admin, "/exam/api/photos/summary");
    if (held.json?.total) await fetchAs(admin, "/exam/api/photos/delete", { method: "POST", body: { scope: "all", expected: held.json.total } });
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  test("an admin with student-images imports a generated photo; the lists show it, and the initials where there is none", async () => {
    const username = student.username.toLowerCase();
    const page = admin.page;
    // A generated picture, no real person: one file named after the username,
    // and an export of a person the directory does not know.
    writeFileSync(path.join(scratch, `${username}.png`), tallPng(134, 200));
    const unknown = { format: "safelearn-student-photos", version: 1, source: "webuntis", exportedAt: new Date().toISOString(), students: [{ class: "9XPH", familyName: "Nobody", givenName: "Known", sourceId: "1", image: `data:image/png;base64,${tallPng(134, 200).toString("base64")}` }] };
    writeFileSync(path.join(scratch, "export.json"), JSON.stringify(unknown));
    await openPage(page, "/exam/photos", ".sl-exam-photos input[type=file]");
    // The bar's Misc list offers the import to this session and marks it (planning-names-and-tabs).
    const photosMarked = async () => {
      const misc = (await readMenus(page)).misc;
      return Boolean(misc?.current && misc.entries.find((entry) => entry.name === "photos")?.selected);
    };
    assert.ok(await photosMarked(), "the module bar offers the page to this session");
    // A class chosen in the bar keeps the import open, with the class chosen, as on the pool.
    await openPage(page, `/exam/photos?year=${yearId}`, ".sl-exam-photos input[type=file]");
    await chooseInBar(page, "class", { value: classId });
    await page.waitForSelector(".sl-exam-photos input[type=file]", { timeout: 10000 });
    assert.equal(new URL(page.url()).pathname, "/exam/photos", "the import stays open");
    assert.equal(await page.$eval('.sl-exam-bar .sl-exam-bar-position[data-position="class"] [aria-selected="true"]', (entry) => entry.dataset.value), String(classId), "the bar shows the class chosen");
    assert.ok(await photosMarked(), "the import's entry stays marked");
    const input = await page.$(".sl-exam-photos input[type=file]");
    await input.uploadFile(path.join(scratch, `${username}.png`), path.join(scratch, "export.json"));
    await page.waitForSelector(".sl-exam-photos-store", { timeout: 20000 });
    const lists = await page.$$eval(".sl-exam-photos-matching h3", (headings) => headings.map((heading) => heading.textContent));
    assert.deepEqual(lists.map((text) => Number(text.match(/\d+/)[0])), [1, 0, 1], "matched, ambiguous, unmatched");
    await click(page, ".sl-exam-photos-store");
    await page.waitForSelector(".sl-exam-photos-stored", { timeout: 20000 });
    assert.match(await page.$eval(".sl-exam-photos-stored", (p) => p.textContent), /\b1\b/, "the page reports one photo stored");

    // The sheet: the photo before the name, the initials for the unknown username.
    await openPage(page, `/exam/courses/${course.id}/gradebook`, `.sl-exam-sheet tr .sl-exam-person-photo img`);
    await page.waitForFunction((user) => {
      const img = [...document.querySelectorAll(".sl-exam-sheet .sl-exam-person-photo img")].find((candidate) => candidate.src.includes(`/exam/photos/${user}?`));
      return img && img.complete && img.naturalWidth === 134;
    }, { timeout: 20000 }, username);
    assert.ok(await page.$(".sl-exam-sheet .sl-exam-person-initials[data-initials]"), "the student without a photo shows initials");
    // A teacher enlarges a photo: its stored size beside the box, outside the
    // row (whose sticky name cell would let the next row paint over it), inside
    // the viewport, and still beside the box once the page is scrolled.
    const enlargedBeside = () =>
      page.$eval(".sl-exam-sheet .sl-exam-person-photo", (box) => {
        const image = document.querySelector(".sl-exam-photo-enlarged");
        if (!image?.isConnected || !image.complete) return null;
        const anchor = box.getBoundingClientRect();
        const shown = image.getBoundingClientRect();
        return {
          size: [Math.round(shown.width), Math.round(shown.height)],
          outsideRow: image.closest("td, th, tr") === null,
          inViewport: shown.top >= 0 && shown.bottom <= window.innerHeight && shown.left >= 0 && shown.right <= window.innerWidth,
          beside: Math.abs(shown.left - (anchor.right + 6)) <= 1 || Math.abs(shown.right - (anchor.left - 6)) <= 1,
          level: Math.abs(shown.top - Math.min(Math.max(6, anchor.top), window.innerHeight - 6 - shown.height)) <= 1,
        };
      });
    await page.evaluate(() => {
      document.documentElement.style.minHeight = "300vh";
      window.scrollTo(0, 0);
    });
    await page.hover(".sl-exam-sheet .sl-exam-person-photo");
    await page.waitForFunction(() => document.querySelector(".sl-exam-photo-enlarged")?.complete, { timeout: 10000 });
    const atTop = await enlargedBeside();
    assert.deepEqual(atTop, { size: [134, 200], outsideRow: true, inViewport: true, beside: true, level: true }, "A teacher enlarges a photo: its stored size, beside the box, above the rows");
    await page.mouse.move(0, 0);
    assert.equal(await page.$(".sl-exam-photo-enlarged"), null, "the enlarged photo closes when the pointer leaves");
    await page.evaluate(() => window.scrollTo(0, 150));
    await page.hover(".sl-exam-sheet .sl-exam-person-photo");
    assert.ok((await page.evaluate(() => window.scrollY)) > 0, "the page stays scrolled while hovering");
    assert.deepEqual(await enlargedBeside(), atTop, "scrolled, the enlarged photo stays beside the box");
    await page.mouse.move(0, 0);
    await page.evaluate(() => {
      document.documentElement.style.minHeight = "";
      window.scrollTo(0, 0);
    });

    // The live view of the offline sitting, with its attendance and group controls, and the correction table.
    await openPage(page, `/exam/sittings/${sitting.id}/live`, `.sl-exam-attendance-table tr[data-username="${username}"] .sl-exam-person-photo img`);
    assert.ok(await page.$(`.sl-exam-attendance-table tr[data-username="${username}"] .sl-exam-attendance-present`), "beside the attendance control");
    assert.ok(await page.$(`.sl-exam-attendance-table tr[data-username="${other}"] .sl-exam-person-initials`));
    await openPage(page, `/exam/tests/${testId}`, `.sl-exam-correction-table tr[data-username="${username}"] th .sl-exam-person-photo img`);
    // The class's roster, photo and initials beside the names.
    await openPage(page, `/exam/classes/${classId}`, `.sl-exam-roster .sl-exam-person-photo img[src*="/exam/photos/${username}?"]`);
    assert.ok(await page.$(".sl-exam-roster .sl-exam-person-initials[data-initials]"), "the roster's student without a photo shows initials");
  });

  test("a teacher without the role sees initials and asks for no photo; a student gets 403 for every photo", async () => {
    const username = student.username.toLowerCase();
    const asked = [];
    const record = (request) => asked.push(request.url());
    teacher.page.on("request", record);
    try {
      await openPage(teacher.page, `/exam/courses/${course.id}/gradebook`, ".sl-exam-sheet .sl-exam-person-initials");
      await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, `.sl-exam-attendance-table tr[data-username="${username}"] .sl-exam-person-initials`);
      await openPage(teacher.page, `/exam/tests/${testId}`, `.sl-exam-correction-table tr[data-username="${username}"] th .sl-exam-person-initials`);
      await openPage(teacher.page, `/exam/classes/${classId}`, ".sl-exam-roster .sl-exam-person-initials");
    } finally {
      teacher.page.off("request", record);
    }
    assert.equal(await teacher.page.$(".sl-exam-person-photo"), null, "no photo in the list");
    assert.deepEqual(asked.filter((url) => url.includes("/exam/photos/")), [], "the browser requests no photo");
    const sheet = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    assert.ok(sheet.students.every((row) => !("photo" in row)), "the payload says for no row that a photo exists");
    const roster = (await fetchAs(teacher, `/exam/api/classes/${classId}`)).json.roster;
    assert.ok(roster.length > 0 && roster.every((row) => !("photo" in row)), "nor does the class's roster");
    assert.equal((await fetchAs(teacher, `/exam/photos/${username}`)).status, 403, "a teacher without the role");
    assert.equal((await fetchAs(student, `/exam/photos/${username}`)).status, 403, "a student, their own photo included");
    assert.equal((await fetchAs(student, `/exam/photos/${other}`)).status, 403);
    const page = await fetchAs(teacher, "/exam/photos");
    assert.ok(page.status === 404 || page.servedFrom !== "/exam/photos", "the import page is not there for a teacher");
    assert.equal((await fetchAs(teacher, "/exam/api/photos/summary")).status, 403);
    await openPage(teacher.page, `/exam/courses/${course.id}`, ".sl-exam-bar");
    assert.equal(await teacher.page.$('.sl-exam-bar [role="option"][data-entry="photos"]'), null, "the bar offers a teacher no import");
  });
});

describe("the question editor", () => {
  let student;
  let teacher;
  let course;
  let categoryId;

  // A 1×1 PNG, and a second, different one.
  const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const otherPixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

  /** A connection to the run's database beside the instance, for what only the server knows. */
  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  /**
   * An upload from inside the page, as the editor sends one: the bytes of
   * `base64`, or `size` bytes starting like a PNG, in a file called `name`.
   */
  async function uploadAs(session, { base64 = null, size = 0, name = "image.png" }) {
    return session.page.evaluate(
      async (address, base64, size, name) => {
        let bytes;
        if (base64 !== null) {
          bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        } else {
          bytes = new Uint8Array(size);
          bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        }
        const response = await fetch(address, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json", "Content-Type": "application/octet-stream" },
          body: new File([bytes], name, { type: "image/png" }),
        });
        let json = null;
        try {
          json = await response.json();
        } catch {
          // Not JSON.
        }
        return { status: response.status, json };
      },
      `${applicationUrl}/exam/api/pool/uploads`,
      base64,
      size,
      name
    );
  }

  /** What an image address answers inside the page: its status and size. */
  const imageAs = (session, reference) =>
    session.page.evaluate(async (address) => {
      const response = await fetch(address, { credentials: "include" });
      return { status: response.status, bytes: (await response.arrayBuffer()).byteLength };
    }, `${applicationUrl}${reference}`);

  /** A complete new question in the checks' category; `overrides` change any field. */
  async function newQuestion(overrides = {}) {
    const created = await fetchAs(teacher, "/exam/api/pool/questions", {
      method: "POST",
      body: {
        categoryId,
        type: "multichoice",
        nameDe: "Editor-Frage",
        nameEn: "Editor question",
        textDe: "<p>Was ist richtig?</p>",
        textEn: "<p>What is right?</p>",
        answers: [
          { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
          { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
        ],
        ...overrides,
      },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json.question;
  }

  /** The question as the editor sends it back unchanged. */
  async function editable(id) {
    const q = (await fetchAs(teacher, `/exam/api/pool/questions/${id}`)).json;
    return {
      version: q.version,
      categoryId: q.categoryId,
      type: q.type,
      nameDe: q.nameDe,
      nameEn: q.nameEn,
      textDe: q.textDe,
      textEn: q.textEn,
      answers: q.answers.map(({ textDe, textEn, correct }) => ({ textDe, textEn, correct })),
    };
  }

  /** A test of `questionIds` for the GB course; with `written`, the student has started it. */
  async function testOf(name, questionIds, { written = false } = {}) {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    if (written) {
      await fetchAs(teacher, `/exam/api/tests/${created.json.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      });
      const writing = await fetchAs(student, `/exam/api/tests/${created.json.id}/attempt`, { method: "POST" });
      assert.equal(writing.status, 200, JSON.stringify(writing.json));
      await fetchAs(student, `/exam/api/attempts/${writing.json.attempt}/submit`, { method: "POST" });
    }
    return created.json;
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course } = await examFixture(teacher));
    const created = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: null, nameDe: "Editor-Checks", nameEn: "Editor checks" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    categoryId = created.json.id;
  });

  test("no student, and no teacher in student view, reaches the editor's pages or changes the pool", async () => {
    const question = await newQuestion();
    const { src } = (await uploadAs(teacher, { base64: pixel })).json;
    const before = await editable(question.id);
    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const page of [`/exam/pool/questions/${question.id}`, `/exam/pool/questions/new?category=${categoryId}`, "/exam/pool/categories"]) {
        assert.deepEqual(await fetchAs(session, page), nothing, `${page} is not there`);
      }
      for (const [method, reference, body] of [
        ["POST", "/exam/api/pool/questions", { ...before, nameDe: "x" }],
        ["PUT", `/exam/api/pool/questions/${question.id}`, { ...before, nameDe: "x" }],
        ["POST", `/exam/api/pool/questions/${question.id}/retire`],
        ["DELETE", `/exam/api/pool/questions/${question.id}`],
        ["POST", "/exam/api/pool/categories", { nameDe: "x", nameEn: "x" }],
        ["PUT", `/exam/api/pool/categories/${categoryId}`, { nameDe: "x", nameEn: "x" }],
        ["DELETE", `/exam/api/pool/categories/${categoryId}`],
      ]) {
        assert.equal((await fetchAs(session, reference, { method, body })).status, 403, `${method} ${reference} is refused`);
      }
      assert.equal((await uploadAs(session, { base64: pixel })).status, 403, "the upload is refused");
      assert.equal((await imageAs(session, src.replace(applicationUrl, ""))).status, 403, "a staged upload is not served");
    };
    await probe(student);
    await setPreferences(teacher, { vt: 0 });
    try {
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }
    assert.deepEqual(await editable(question.id), before, "the question is unchanged");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/categories`)).json.find((c) => c.id === categoryId).nameDe, "Editor-Checks");
  });

  test("a mismatch is refused with the answer named, and nothing is stored", async () => {
    const question = await newQuestion();
    const input = await editable(question.id);
    input.answers[1].textEn = "";
    input.answers[1].correct = true;
    const refused = await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: input });
    assert.equal(refused.status, 422);
    assert.deepEqual(
      refused.json.problems.map((p) => [p.field, p.answer, p.message]),
      [
        ["textEn", 2, "Answer 2 has no English text."],
        ["answers", null, "Exactly one answer may be correct in a single-choice question."],
      ]
    );
    assert.equal((await editable(question.id)).answers[1].textEn, "<p>that</p>");
  });

  test("a styled save is stored without style and script", async () => {
    const question = await newQuestion();
    const input = await editable(question.id);
    input.textDe = '<p style="color: red" onclick="alert(1)">Was ist <b>richtig</b>?</p><script>alert(1)</script><img src="x" onerror="alert(1)">';
    const saved = await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: input });
    assert.equal(saved.status, 422, "an image from outside the module is refused");
    input.textDe = '<p style="color: red" onclick="alert(1)">Was ist <b>richtig</b>?</p><script>alert(1)</script>';
    const stored = await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: input });
    assert.equal(stored.status, 200, JSON.stringify(stored.json));
    assert.equal(stored.json.question.textDe, "<p>Was ist <b>richtig</b>?</p>");
  });

  test("a written test's snapshot is unchanged after an edit; the second of two concurrent saves is refused", async () => {
    const question = await newQuestion();
    const written = await testOf("Editor: written", [question.id], { written: true });
    const snapshot = (await fetchAs(teacher, `/exam/api/tests/${written.id}`)).json.questions;
    const first = await editable(question.id);
    const second = await editable(question.id);
    first.textDe = "<p>Neu formuliert</p>";
    first.answers[0].correct = false;
    first.answers[1].correct = true;
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: first })).status, 200);
    // The snapshot stays; the page only marks the question as corrected in the pool (written-test-question-correction).
    const after = (await fetchAs(teacher, `/exam/api/tests/${written.id}`)).json.questions;
    const unmarked = (questions) => questions.map(({ changedInPool, poolMatches, ...rest }) => rest);
    assert.deepEqual(unmarked(after), unmarked(snapshot), "the written test keeps its snapshot");
    assert.deepEqual(after.map((q) => q.changedInPool), [true], "and marks the correction it could take over");
    second.nameDe = "Zweiter Stand";
    const late = await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: second });
    assert.equal(late.status, 409);
    assert.match(late.json.error, /changed in the meantime/);
    const kept = await editable(question.id);
    assert.deepEqual([kept.nameDe, kept.textDe], ["Editor-Frage", "<p>Neu formuliert</p>"], "the first save is kept");
  });

  test("the editor opens from the preview, saves a fix, and returns to the browser with the category chosen", async () => {
    const question = await newQuestion({ nameDe: "Tippfehler-Frage", nameEn: "Typo question" });
    await openPage(teacher.page, `/exam/pool?category=${categoryId}`, `.sl-exam-pool-questions tr[data-question="${question.id}"]`);
    assert.equal(await teacher.page.$eval(".sl-exam-pool-category.is-chosen", (el) => el.dataset.category), String(categoryId), "the category is chosen");
    assert.equal(await teacher.page.$eval(".sl-exam-pool-new", (el) => el.hidden), false, "New question is offered");
    await click(teacher.page, `.sl-exam-pool-questions tr[data-question="${question.id}"] button`);
    await teacher.page.waitForSelector(".sl-exam-pool-edit", { timeout: 10000 });
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-pool-edit")]);
    await teacher.page.waitForSelector(".sl-exam-editor sl-rich-text .sl-rich-text-area", { visible: true, timeout: 20000 });
    const shown = await teacher.page.evaluate(() => ({
      heading: document.querySelector("#markdown-content h1")?.textContent,
      current: document.querySelector(".sl-exam-bar-page[aria-current]")?.dataset.page,
      titles: [document.querySelector("input[name=nameDe]").value, document.querySelector("input[name=nameEn]").value],
      // A choice question's texts; the model solution's row is there, hidden, for free text.
      texts: [...document.querySelectorAll(".sl-exam-editor-row:not(.sl-exam-editor-answer, .sl-exam-editor-solution) sl-rich-text")].map((el) => el.value),
      solutionHidden: document.querySelector(".sl-exam-editor-solution").hidden,
      answers: [...document.querySelectorAll(".sl-exam-editor-answer")].map((row) => [
        row.querySelector("input").checked,
        ...[...row.querySelectorAll("sl-rich-text")].map((el) => el.value),
      ]),
      toolbar: [...document.querySelector("sl-rich-text .sl-rich-text-toolbar").querySelectorAll("button")].map((b) => b.dataset.action),
      answerTools: [...document.querySelectorAll('.sl-exam-editor-answer[data-answer="1"] .sl-exam-editor-label button')].map((b) => b.title),
    }));
    assert.deepEqual(shown, {
      heading: "Edit: Tippfehler-Frage",
      current: "pool",
      titles: ["Tippfehler-Frage", "Typo question"],
      texts: ["<p>Was ist richtig?</p>", "<p>What is right?</p>"],
      solutionHidden: true,
      answers: [
        [true, "<p>das</p>", "<p>this</p>"],
        [false, "<p>jenes</p>", "<p>that</p>"],
      ],
      toolbar: ["bold", "italic", "code", "codeblock", "ul", "ol", "image"],
      answerTools: ["Remove"],
    });

    // The second answer becomes the correct one, and a third is added.
    await click(teacher.page, '.sl-exam-editor-answer[data-answer="2"] input[type=radio]');
    await click(teacher.page, ".sl-exam-editor-add");
    await teacher.page.type('.sl-exam-editor-answer[data-answer="3"] .sl-exam-editor-de .sl-rich-text-area', "beides");
    await click(teacher.page, ".sl-exam-editor-actions button[type=submit]");
    await teacher.page.waitForSelector(".sl-exam-editor-problems li", { timeout: 10000 });
    const refused = await teacher.page.evaluate(() => ({
      problems: [...document.querySelectorAll(".sl-exam-editor-problems li")].map((li) => li.textContent),
      marked: [...document.querySelectorAll(".is-refused")].map((el) => el.closest("[data-answer]")?.dataset.answer + (el.closest(".sl-exam-editor-en") ? "/en" : "/de")),
    }));
    assert.deepEqual(refused, { problems: ["Answer 3 has no English text."], marked: ["3/en"] }, "the problem is shown at its field");
    await teacher.page.type('.sl-exam-editor-answer[data-answer="3"] .sl-exam-editor-en .sl-rich-text-area', "both");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-editor-actions button[type=submit]")]);
    assert.equal(new URL(teacher.page.url()).search, `?category=${categoryId}`, "back in the browser with the category chosen");
    const saved = await editable(question.id);
    assert.deepEqual(saved.answers.map((a) => [a.textDe, a.textEn, a.correct]), [
      ["<p>das</p>", "<p>this</p>", false],
      ["<p>jenes</p>", "<p>that</p>", true],
      ["beides", "both", false],
    ]);
  });

  test("a new question from the browser: the rich-text field formats, filters a paste and uploads images by paste and button", async () => {
    await openPage(teacher.page, `/exam/pool?category=${categoryId}`, ".sl-exam-pool-new:not([hidden])");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-pool-new")]);
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/pool/questions/new");
    await teacher.page.waitForSelector(".sl-exam-editor sl-rich-text .sl-rich-text-area", { visible: true, timeout: 20000 });
    assert.equal(await teacher.page.$eval("select[name=categoryId]", (el) => el.value), String(categoryId), "the browser's category is chosen");

    const de = '.sl-exam-editor-row:not(.sl-exam-editor-answer) .sl-exam-editor-de';
    const en = '.sl-exam-editor-row:not(.sl-exam-editor-answer) .sl-exam-editor-en';
    await teacher.page.type("input[name=nameDe]", "Formatiert");
    await teacher.page.type("input[name=nameEn]", "Formatted");
    // Bold and inline code on a selection; a code block on a line of its own.
    await click(teacher.page, `${de} .sl-rich-text-area`);
    await teacher.page.keyboard.type("fett");
    await teacher.page.evaluate((selector) => {
      const area = document.querySelector(`${selector} .sl-rich-text-area`);
      const range = document.createRange();
      range.selectNodeContents(area);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }, de);
    await click(teacher.page, `${de} button[data-action=bold]`);
    await teacher.page.keyboard.press("End");
    await click(teacher.page, `${de} button[data-action=bold]`);
    await teacher.page.keyboard.type(" und ");
    await teacher.page.keyboard.type("x = 1");
    await teacher.page.keyboard.down("Shift");
    for (let i = 0; i < 5; i += 1) await teacher.page.keyboard.press("ArrowLeft");
    await teacher.page.keyboard.up("Shift");
    await click(teacher.page, `${de} button[data-action=code]`);
    const german = await teacher.page.$eval(`${de} sl-rich-text`, (el) => el.value);
    // Chrome keeps the space after the bold word as `&nbsp;`.
    assert.match(german, /^<b>fett<\/b>(?:&nbsp;| )und <code>x = 1<\/code>$/);

    // A paste from a web page keeps words and basic formatting only; a
    // pasted image file goes through the upload.
    await click(teacher.page, `${en} .sl-rich-text-area`);
    await teacher.page.evaluate((selector, pixel) => {
      const area = document.querySelector(`${selector} .sl-rich-text-area`);
      const paste = (fill) => {
        const data = new DataTransfer();
        fill(data);
        area.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      };
      paste((data) => data.setData("text/html", '<p style="color:red" class="x" onclick="alert(1)">Pasted <span style="font-weight:bold"><strong>bold</strong></span><script>alert(1)</script></p>'));
      const bytes = Uint8Array.from(atob(pixel), (c) => c.charCodeAt(0));
      paste((data) => data.items.add(new File([bytes], "clip.png", { type: "image/png" })));
    }, en, pixel);
    await teacher.page.waitForFunction((selector) => document.querySelector(`${selector} .sl-rich-text-area img`), { timeout: 10000 }, en);
    const english = await teacher.page.$eval(`${en} sl-rich-text`, (el) => el.value);
    assert.match(english, /^<p>Pasted <strong>bold<\/strong><img src="\/exam\/api\/pool\/uploads\/[0-9a-f]{32}" alt=""><\/p>$/);

    // The image button uploads a chosen file; a PDF is refused under the field.
    const dir = mkdtempSync(path.join(os.tmpdir(), "safelearn-editor-upload-"));
    try {
      writeFileSync(path.join(dir, "button.png"), Buffer.from(otherPixel, "base64"));
      writeFileSync(path.join(dir, "fake.png"), "%PDF-1.7\n");
      const input = await teacher.page.$(`${de} input[type=file]`);
      await click(teacher.page, `${de} .sl-rich-text-area`);
      await input.uploadFile(path.join(dir, "fake.png"));
      await teacher.page.waitForFunction((selector) => /not an image/.test(document.querySelector(`${selector} .sl-rich-text-status`).textContent), { timeout: 10000 }, de);
      await input.uploadFile(path.join(dir, "button.png"));
      await teacher.page.waitForFunction((selector) => document.querySelector(`${selector} .sl-rich-text-area img`), { timeout: 10000 }, de);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    const answers = await teacher.page.$$(".sl-exam-editor-answer");
    for (const [index, row] of answers.entries()) {
      await (await row.$(".sl-exam-editor-de .sl-rich-text-area")).type(`Antwort ${index + 1}`);
      await (await row.$(".sl-exam-editor-en .sl-rich-text-area")).type(`Answer ${index + 1}`);
    }
    await click(teacher.page, '.sl-exam-editor-answer[data-answer="1"] input[type=radio]');
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-editor-actions button[type=submit]")]);
    const created = (await fetchAs(teacher, `/exam/api/pool/questions?category=${categoryId}&q=Formatiert`)).json;
    assert.equal(created.length, 1);
    const stored = await editable(created[0].id);
    assert.match(stored.textDe, /^<b>fett<\/b>(?:&nbsp;| )und <code>x = 1<\/code><img src="\/exam\/api\/images\/\d+" alt="">$/);
    assert.match(stored.textEn, /^<p>Pasted <strong>bold<\/strong><img src="\/exam\/api\/images\/\d+" alt=""><\/p>$/);
    assert.notEqual(/images\/(\d+)/.exec(stored.textDe)[1], /images\/(\d+)/.exec(stored.textEn)[1], "two different pictures, two images");
    assert.deepEqual(stored.answers.map((a) => [a.textDe, a.textEn, a.correct]), [["Antwort 1", "Answer 1", true], ["Antwort 2", "Answer 2", false]]);
  });

  test("a free-text question: written in the editor with its model solution, found by its type, previewed in English, and without a box for an online test", async () => {
    const choice = await newQuestion({ nameDe: "Wahl neben Freitext", nameEn: "Choice beside free text" });
    await openPage(teacher.page, `/exam/pool/questions/new?category=${categoryId}&course=${course.id}`, ".sl-exam-editor sl-rich-text .sl-rich-text-area");
    const shown = () =>
      teacher.page.evaluate(() => ({
        answers: document.querySelector(".sl-exam-editor-answers").checkVisibility() ? document.querySelectorAll(".sl-exam-editor-answer").length : 0,
        solution: document.querySelector(".sl-exam-editor-solution").checkVisibility(),
      }));
    assert.deepEqual(await shown(), { answers: 2, solution: false }, "a choice question shows its answers");
    const text = ".sl-exam-editor-row:not(.sl-exam-editor-answer):not(.sl-exam-editor-solution)";
    await teacher.page.type("input[name=nameDe]", "Freitext-Check");
    await teacher.page.type("input[name=nameEn]", "Free-text check");
    await teacher.page.type(`${text} .sl-exam-editor-de .sl-rich-text-area`, "Erkläre PUT.");
    await teacher.page.type(`${text} .sl-exam-editor-en .sl-rich-text-area`, "Explain PUT.");
    await teacher.page.type('.sl-exam-editor-answer[data-answer="1"] .sl-exam-editor-de .sl-rich-text-area', "kept");

    await teacher.page.select("select[name=type]", "freetext");
    assert.deepEqual(await shown(), { answers: 0, solution: true }, "the model solution in place of the answers");
    assert.deepEqual(
      await teacher.page.$$eval(".sl-exam-editor-solution > div", (cells) => cells.map((cell) => cell.lang || cell.textContent)),
      ["Model solution", "de", "en"],
      "both languages side by side"
    );
    await teacher.page.select("select[name=type]", "multichoiceset");
    assert.equal(await teacher.page.$eval('.sl-exam-editor-answer[data-answer="1"] .sl-exam-editor-de sl-rich-text', (el) => el.value), "kept", "the answers are kept until the save");
    await teacher.page.select("select[name=type]", "freetext");

    await teacher.page.type(".sl-exam-editor-solution .sl-exam-editor-de .sl-rich-text-area", "PUT ersetzt die Ressource.");
    await click(teacher.page, ".sl-exam-editor-actions button[type=submit]");
    await teacher.page.waitForSelector(".sl-exam-editor-problems li", { timeout: 10000 });
    assert.deepEqual(await teacher.page.$$eval(".sl-exam-editor-problems li", (items) => items.map((li) => li.textContent)), ["The English model solution is missing."]);
    assert.ok(await teacher.page.$(".sl-exam-editor-solution .sl-exam-editor-en sl-rich-text.is-refused"), "marked at its field");
    await teacher.page.type(".sl-exam-editor-solution .sl-exam-editor-en .sl-rich-text-area", "PUT replaces the resource.");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-editor-actions button[type=submit]")]);
    const [created] = (await fetchAs(teacher, `/exam/api/pool/questions?category=${categoryId}&q=Freitext-Check`)).json;
    const stored = (await fetchAs(teacher, `/exam/api/pool/questions/${created.id}`)).json;
    assert.deepEqual([stored.type, stored.answers, stored.solutionDe, stored.solutionEn], ["freetext", [], "PUT ersetzt die Ressource.", "PUT replaces the resource."]);

    // The browser, with the course in the bar: the type selector narrows the list.
    const row = `.sl-exam-pool-questions tr[data-question="${created.id}"]`;
    await openPage(teacher.page, `/exam/pool?category=${categoryId}&course=${course.id}`, row);
    assert.ok((await teacher.page.$$(".sl-exam-pool-questions tbody tr")).length > 1, "all types at first");
    assert.deepEqual(
      await teacher.page.$$eval(".sl-exam-pool-type option", (options) => options.map((option) => option.textContent)),
      ["All types", "Several correct answers", "One correct answer", "True / false", "Free text"]
    );
    await teacher.page.select(".sl-exam-pool-type", "freetext");
    const boxes = await teacher.page.$$eval(".sl-exam-pool-questions tbody tr", (rows) => rows.map((tr) => tr.querySelector(".sl-exam-pool-box") !== null));
    const listed = (await poolRows(teacher.page)).map((row, index) => ({ id: row.id, box: boxes[index], paperOnly: row.marks.paperOnly, type: row.type }));
    assert.deepEqual(listed, [{ id: created.id, box: false, paperOnly: { text: "paper only", title: "Online tests cannot hold free-text questions." }, type: { text: "Text", title: "Free text" } }]);
    await click(teacher.page, `${row} .sl-exam-pool-name`);
    await teacher.page.waitForSelector(".sl-exam-pool-solution", { timeout: 10000 });
    assert.equal(await teacher.page.$eval(row, (tr) => tr.classList.contains("is-chosen")), false, "a click does not choose it");
    await click(teacher.page, ".sl-exam-pool-languages button:nth-child(2)");
    await teacher.page.waitForFunction(() => document.querySelector(".sl-exam-pool-question")?.lang === "en", { timeout: 10000 });
    const preview = await teacher.page.evaluate(() => ({
      text: document.querySelector(".sl-exam-pool-text").textContent,
      heading: document.querySelector(".sl-exam-pool-solution h3").textContent,
      solution: document.querySelector(".sl-exam-pool-solution-text").textContent,
      answers: document.querySelectorAll(".sl-exam-pool-answers li").length,
    }));
    assert.deepEqual(preview, { text: "Explain PUT.", heading: "Model solution", solution: "PUT replaces the resource.", answers: 0 });
    await teacher.page.select(".sl-exam-pool-type", "");
    assert.ok((await teacher.page.$$(".sl-exam-pool-questions tbody .sl-exam-pool-box")).length > 0, "choice questions keep their box");

    // The server refuses it for an online test whatever the page sends.
    const refused = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Freitext online", questionIds: [created.id] } });
    assert.equal(refused.status, 400);
    assert.match(refused.json.error, /Freitext-Check.*free-text question/);
    // Out of the checks' category again, so that the checks after this one count as before.
    for (const id of [created.id, choice.id]) {
      const gone = await fetchAs(teacher, `/exam/api/pool/questions/${id}`, { method: "DELETE", body: { tests: 0 } });
      assert.equal(gone.status, 200, JSON.stringify(gone.json));
    }
  });

  test("uploads: 20 MB and a renamed PDF refused, an unsaved one gone after the purge", async () => {
    const huge = await uploadAs(teacher, { size: 20 * 1024 * 1024 });
    assert.equal(huge.status, 413);
    assert.match(huge.json.error, /2 MB/);
    const pdf = await uploadAs(teacher, { base64: Buffer.from("%PDF-1.7\n%âãÏÓ\n1 0 obj\n").toString("base64"), name: "picture.png" });
    assert.equal(pdf.status, 400);
    assert.match(pdf.json.error, /not an image/);
    const staged = await uploadAs(teacher, { base64: pixel });
    assert.equal(staged.status, 200, JSON.stringify(staged.json));
    assert.deepEqual(await imageAs(teacher, staged.json.src), { status: 200, bytes: Buffer.from(pixel, "base64").length });
    // A day passes without a save; the server purges at start and daily with
    // this same function.
    database((db) => {
      db.prepare("UPDATE image_upload SET uploaded_at = ?").run(new Date(Date.now() - 25 * 3600 * 1000).toISOString());
      purgeUploads(db);
    });
    assert.equal((await imageAs(teacher, staged.json.src)).status, 404, "the unsaved upload is gone");
  });

  test("a new question with an uploaded image is shown in the browser and in a test assembled from it", async () => {
    const { src } = (await uploadAs(teacher, { base64: otherPixel })).json;
    const question = await newQuestion({ nameDe: "Bildfrage", nameEn: "Picture question", textDe: `<p>Siehe <img src="${src}" alt=""></p>`, textEn: `<p>See <img src="${src}" alt=""></p>` });
    const [, imageId] = /\/exam\/api\/images\/(\d+)/.exec(question.textDe);
    assert.equal(question.textEn, `<p>See <img src="/exam/api/images/${imageId}" alt=""></p>`, "one image for both languages");
    assert.equal((await imageAs(teacher, src)).status, 404, "the upload became the question's image");

    await openPage(teacher.page, `/exam/pool?category=${categoryId}`, `.sl-exam-pool-questions tr[data-question="${question.id}"]`);
    await click(teacher.page, `.sl-exam-pool-questions tr[data-question="${question.id}"] button`);
    await teacher.page.waitForSelector(".sl-exam-pool-text img", { timeout: 10000 });
    await teacher.page.waitForFunction(() => [...document.querySelectorAll(".sl-exam-pool-text img")].every((img) => img.complete && img.naturalWidth === 1), { timeout: 10000 });

    const test = await testOf("Editor: picture", [question.id]);
    await openPage(teacher.page, `/exam/tests/${test.id}`, ".sl-exam-test-questions img");
    await teacher.page.waitForFunction(() => [...document.querySelectorAll(".sl-exam-test-questions img")].every((img) => img.complete && img.naturalWidth === 1), { timeout: 10000 });
    await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
  });

  test("the board solution fits the screen: a question whose image is taller than the window shrinks until all of it shows, a short slide is left alone, and a smaller window keeps the fit", async () => {
    const { src } = (await uploadAs(teacher, { base64: tallPng(200, 2000).toString("base64") })).json;
    const question = await newQuestion({ nameDe: "Hohes Bild", nameEn: "Tall picture", textDe: `<p>Siehe <img src="${src}" alt=""></p>`, textEn: `<p>See <img src="${src}" alt=""></p>` });
    const test = await testOf("Editor: tall picture", [question.id]);
    const page = await teacher.page.browserContext().newPage();
    /** The current slide: its fit, and how far anything on it lies outside the window. */
    const current = () =>
      page.evaluate(() => {
        const slide = Reveal.getCurrentSlide();
        // A code block scrolls inside its own box; what it hides is not off the screen.
        const clipped = (element) => {
          for (let parent = element.parentElement; parent && parent !== slide; parent = parent.parentElement) {
            if (getComputedStyle(parent).overflow !== "visible") return true;
          }
          return false;
        };
        let outside = 0;
        for (const element of slide.querySelectorAll("*")) {
          const box = element.getBoundingClientRect();
          if ((box.width === 0 && box.height === 0) || clipped(element)) continue;
          outside = Math.max(outside, box.bottom - innerHeight, -box.top, box.right - innerWidth, -box.left);
        }
        const image = slide.querySelector("img")?.getBoundingClientRect() ?? null;
        return {
          fit: slide.hasAttribute("data-sl-fit"),
          scale: slide.style.scale === "" ? null : Number(slide.style.scale),
          outside: Math.round(outside),
          image: image && { top: image.top, bottom: image.bottom, height: image.height },
        };
      });
    /** Until the current slide stands still: a slide transition moves it for most of a second. */
    const settle = () =>
      page.waitForFunction(
        () =>
          new Promise((resolve) => {
            const where = () => JSON.stringify(Reveal.getCurrentSlide().getBoundingClientRect());
            const first = where();
            setTimeout(() => resolve(where() === first), 300);
          }),
        { timeout: 10000, polling: 100 }
      );
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await openPage(page, `/exam/tests/${test.id}/solution`, ".reveal");
      await page.waitForFunction(() => window.Reveal?.isReady() && document.body.style.display !== "none", { timeout: 20000 });
      await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalHeight > 0), { timeout: 10000 });

      await page.evaluate(() => Reveal.slide(0));
      await settle();
      assert.deepEqual(
        await page.evaluate(() => [Reveal.getCurrentSlide().hasAttribute("data-sl-fit"), Reveal.getCurrentSlide().style.scale]),
        [false, ""],
        "the title slide fits as it is and carries no fit"
      );

      await page.evaluate(() => Reveal.slide(1));
      await page.waitForFunction(() => Reveal.getCurrentSlide().hasAttribute("data-sl-fit"), { timeout: 5000 });
      await settle();
      const large = await current();
      assert.ok(large.scale > 0 && large.scale < 1, `the question's slide is shrunk: ${large.scale}`);
      assert.ok(large.outside <= 2, `nothing of the slide runs off the 1280×800 window: ${large.outside}px`);
      assert.ok(large.image.top >= 0 && large.image.bottom <= 800 + 2, `the whole image is on the screen: ${JSON.stringify(large.image)}`);
      assert.equal(
        await page.evaluate(() => {
          const slide = Reveal.getCurrentSlide();
          return [slide.querySelector("h3"), ...slide.querySelectorAll(".sl-board-answers li")].every((element) => element.getBoundingClientRect().bottom <= innerHeight);
        }),
        true,
        "the heading and every answer as well"
      );

      await page.setViewport({ width: 1024, height: 768 });
      await settle();
      const smaller = await current();
      assert.ok(smaller.scale < large.scale, `a smaller window shrinks it further: ${smaller.scale} after ${large.scale}`);
      assert.ok(smaller.outside <= 2, `and it still fits: ${smaller.outside}px`);
    } finally {
      await page.close();
      await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
    }
  });

  test("retire, revive and delete: a retired question stays in its tests, a deletion confirms its planned tests, a fresh one goes with its images", async () => {
    const used = await newQuestion({ nameDe: "Benutzt", nameEn: "Used" });
    const test = await testOf("Editor: usage", [used.id]);
    const refused = await fetchAs(teacher, `/exam/api/pool/questions/${used.id}`, { method: "DELETE" });
    assert.equal(refused.status, 409, "the planned test holding it was not confirmed");
    assert.match(refused.json.error, /planned tests holding this question have changed/);
    const snapshot = (await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.questions;
    const retired = await fetchAs(teacher, `/exam/api/pool/questions/${used.id}/retire`, { method: "POST" });
    assert.equal(retired.json.retired, true);
    assert.deepEqual(retired.json.usage.map((u) => u.testId), [test.id], "the usage stays");
    assert.deepEqual((await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.questions, snapshot, "the test stays");
    assert.ok(!(await fetchAs(teacher, `/exam/api/pool/questions?category=${categoryId}`)).json.some((q) => q.id === used.id), "hidden in the browser");
    assert.ok((await fetchAs(teacher, `/exam/api/pool/questions?category=${categoryId}&retired=1`)).json.some((q) => q.id === used.id && q.retired), "listed when asked for");
    const assembled = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Editor: retired", questionIds: [used.id] } });
    assert.equal(assembled.status, 400);
    assert.match(assembled.json.error, /retired/);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${used.id}/revive`, { method: "POST" })).json.retired, false);
    const again = await testOf("Editor: revived", [used.id]);
    await fetchAs(teacher, `/exam/api/tests/${again.id}`, { method: "DELETE" });
    await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });

    const { src } = (await uploadAs(teacher, { base64: pixel })).json;
    const fresh = await newQuestion({ nameDe: "Frisch", nameEn: "Fresh", textDe: `<p><img src="${src}"></p>` });
    const [, imageId] = /\/exam\/api\/images\/(\d+)/.exec(fresh.textDe);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${fresh.id}`, { method: "DELETE" })).status, 200);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${fresh.id}`)).status, 404);
    assert.equal((await imageAs(teacher, `/exam/api/images/${imageId}`)).status, 404, "its image is gone");
    assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM answer WHERE question_id = ?").get(fresh.id).n), 0, "and its answers");
  });

  test("categories: a non-empty one is not deleted, none moves into its own subtree, a moved question keeps its usage", async () => {
    const parent = (await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: categoryId, nameDe: "HTTP und REST", nameEn: "HTTP and REST" } })).json;
    const child = (await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: parent.id, nameDe: "Caching", nameEn: "Caching" } })).json;
    const duplicate = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: parent.id, nameDe: "Caching", nameEn: "Other" } });
    assert.equal(duplicate.status, 409);
    const tree = async () => JSON.stringify((await fetchAs(teacher, "/exam/api/pool/categories")).json);
    const before = await tree();
    const cycle = await fetchAs(teacher, `/exam/api/pool/categories/${parent.id}`, { method: "PUT", body: { parentId: child.id } });
    assert.equal(cycle.status, 400);
    assert.equal(await tree(), before, "the tree is unchanged");

    const question = await newQuestion({ nameDe: "Wandert", nameEn: "Moves", categoryId: child.id });
    const test = await testOf("Editor: moving", [question.id]);
    const full = await fetchAs(teacher, `/exam/api/pool/categories/${child.id}`, { method: "DELETE" });
    assert.equal(full.status, 409);
    assert.match(full.json.error, /1 question/);
    const input = { ...(await editable(question.id)), categoryId: parent.id };
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "PUT", body: input })).status, 200);
    const listed = (await fetchAs(teacher, `/exam/api/pool/questions?category=${parent.id}`)).json.find((q) => q.id === question.id);
    assert.deepEqual([listed.category.de.at(-1), listed.uses], ["HTTP und REST", 1]);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/categories/${child.id}`, { method: "DELETE" })).status, 200, "empty now, it goes");

    await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
  });

  // ------------------------------------------- the category tree in the pool

  /** The pool's tree as `[nameDe, [children…]]` for the categories named `names` and below. */
  async function treeOf(names) {
    const shape = (nodes) => nodes.map((node) => [node.nameDe, shape(node.children)]);
    const all = (await fetchAs(teacher, "/exam/api/pool/categories")).json;
    return shape(all.filter((node) => names.includes(node.nameDe)));
  }

  /** Three fresh top-level categories for one check, in this order. */
  async function threeCategories(prefix) {
    const made = [];
    for (const name of ["A", "B", "C"]) {
      const created = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: null, nameDe: `${prefix} ${name}`, nameEn: `${prefix} ${name} (en)` } });
      assert.equal(created.status, 200, JSON.stringify(created.json));
      made.push(created.json);
    }
    return made;
  }

  const rowOf = (id) => `.sl-exam-pool-tree li[data-category="${id}"] > .sl-exam-tree-row`;
  const nameOf = (id) => `${rowOf(id)} .sl-exam-pool-category`;

  /**
   * Where on `selector` to point: `share` of its height down, a little in from its left.
   * Measured once the row holds still: the pool's list and filters fill in after
   * the tree, the page's height changes with them, and a row scrolled to the
   * middle moves with it - a press at the old place then misses the row.
   */
  async function pointAt(selector, share = 0.5) {
    await teacher.page.$eval(selector, (element) => element.scrollIntoView({ block: "center" }));
    await whenStill(
      teacher.page,
      (selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        return box ? [box.left, box.top, box.width, box.height] : null;
      },
      { frames: 6, args: [selector] }
    );
    return teacher.page.$eval(
      selector,
      (element, share) => {
        const box = element.getBoundingClientRect();
        return { x: box.left + Math.min(box.width / 2, 60), y: box.top + box.height * share };
      },
      share
    );
  }

  /** Drags `from` onto `to` (`share` of its height down) with the mouse, or with a finger after a long press. */
  async function drag(from, to, share = 0.5, { touch = false } = {}) {
    const page = teacher.page;
    const start = await pointAt(from);
    let finger = null;
    let pressed = false;
    const moveTo = (x, y) => (touch ? finger.move(x, y) : page.mouse.move(x, y));
    try {
      if (touch) {
        finger = await page.touchscreen.touchStart(start.x, start.y);
        await new Promise((resolve) => setTimeout(resolve, 450));
      } else {
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        pressed = true;
        await page.mouse.move(start.x + 10, start.y + 10, { steps: 3 });
      }
      await page.waitForSelector(".sl-exam-drag-ghost", { timeout: 5000 });
      const end = await pointAt(to, share);
      for (let step = 1; step <= 6; step++) await moveTo(start.x + ((end.x - start.x) * step) / 6, start.y + ((end.y - start.y) * step) / 6);
      await moveTo(end.x, end.y);
    } finally {
      // Released also when the drag failed, so no button stays pressed for the next check.
      if (touch) await finger?.end();
      else if (pressed) await page.mouse.up();
    }
  }

  async function openPoolTree() {
    await openPage(teacher.page, `/exam/pool`, ".sl-exam-pool-tree li[role=treeitem]");
  }

  /** Waits until the pool's tree, drawn anew, shows `selector`. */
  const shown = (selector) => teacher.page.waitForSelector(selector, { timeout: 10000 });

  /** Opens the menu of category `id` by its ⋯ button. */
  async function openMenu(id) {
    await click(teacher.page, `${rowOf(id)} .sl-exam-tree-menu-button`);
    await teacher.page.waitForSelector(".sl-exam-tree-menu:not([hidden])", { timeout: 5000 });
  }

  /** `entry` in the open menu. */
  const inMenu = (entry) => `.sl-exam-tree-menu:not([hidden]) ${entry}`;

  test("tree: a category dragged onto another becomes its last subcategory, and between two stands there - by mouse and by touch", async () => {
    const [a, b, c] = await threeCategories("Ziehen");
    const names = [a.nameDe, b.nameDe, c.nameDe];
    await openPoolTree();
    await drag(nameOf(c.id), rowOf(a.id));
    await shown(`.sl-exam-pool-tree li[data-category="${a.id}"] li[data-category="${c.id}"]`);
    assert.deepEqual(await treeOf(names), [[a.nameDe, [[c.nameDe, []]]], [b.nameDe, []]], "onto A: C is A's subcategory");

    await drag(nameOf(c.id), rowOf(b.id), 0.1);
    await shown(`.sl-exam-pool-tree > ul > li[data-category="${c.id}"]`);
    assert.deepEqual(await treeOf(names), [[a.nameDe, []], [c.nameDe, []], [b.nameDe, []]], "onto B's upper edge: C stands between A and B");

    await drag(nameOf(a.id), rowOf(b.id), 0.5, { touch: true });
    await shown(`.sl-exam-pool-tree li[data-category="${b.id}"] li[data-category="${a.id}"]`);
    assert.deepEqual(await treeOf(names), [[c.nameDe, []], [b.nameDe, [[a.nameDe, []]]]], "a long press and a drag with a finger");
  });

  test("tree: a question dragged from the list onto a category moves there, and the list is drawn anew", async () => {
    const [target] = await threeCategories("Frage-Ziel");
    const question = await newQuestion({ nameDe: "Gezogen", nameEn: "Dragged" });
    // Opened on its category, so the list is not drawn anew under the drag.
    await openPage(teacher.page, `/exam/pool?category=${categoryId}`, "#markdown-content");
    const row = `.sl-exam-pool-questions tr[data-question="${question.id}"]`;
    await teacher.page.waitForSelector(row, { timeout: 20000 });
    await drag(`${row} .sl-exam-pool-name`, rowOf(target.id));
    await teacher.page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, row);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`)).json.categoryId, target.id);
  });

  test("tree: a drag held at the lower edge scrolls on, in the pool's column and on a narrow screen", async () => {
    const made = [];
    for (let index = 0; index < 40; index++) {
      made.push((await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: null, nameDe: `Rollen ${String(index).padStart(2, "0")}`, nameEn: `Scroll ${index}` } })).json);
    }
    const page = teacher.page;
    const before = page.viewport();
    /** How far the tree and the page have scrolled together. */
    const scrolled = () => page.evaluate(() => document.querySelector(".sl-exam-pool-tree").scrollTop + (document.scrollingElement?.scrollTop ?? 0));
    try {
      for (const viewport of [{ width: 1280, height: 700 }, { width: 900, height: 700 }]) {
        await page.setViewport(viewport);
        await openPoolTree();
        await page.evaluate(() => window.scrollTo(0, 0));
        // The tree's first category, in view at the top; the drag is cancelled, so it stays where it is.
        const start = await page.$eval('.sl-exam-pool-tree li[data-category]:not([data-category=""]) > .sl-exam-tree-row .sl-exam-pool-category', (element) => {
          const box = element.getBoundingClientRect();
          return { x: box.left + 10, y: box.top + box.height / 2 };
        });
        const at = await scrolled();
        await page.mouse.move(start.x, start.y);
        await page.mouse.down();
        try {
          await page.mouse.move(start.x + 10, start.y + 10, { steps: 3 });
          await page.waitForSelector(".sl-exam-drag-ghost", { timeout: 5000 });
          // Held at the window's lower edge, below the tree's column.
          await page.mouse.move(start.x, viewport.height - 4, { steps: 6 });
          await new Promise((resolve) => setTimeout(resolve, 1000));
          assert.ok((await scrolled()) > at + 50, `${viewport.width}px: held at the edge, the tree scrolls on (${at} → ${await scrolled()})`);
          await page.keyboard.press("Escape");
        } finally {
          await page.mouse.up();
        }
      }
    } finally {
      await page.setViewport(before ?? { width: 1280, height: 800 });
      for (const category of made) await fetchAs(teacher, `/exam/api/pool/categories/${category.id}`, { method: "DELETE" });
    }
  });

  test("tree: a refused drop leaves the order as it was and says why at the dragged category", async () => {
    const [a, b] = await threeCategories("Verweigert");
    const child = (await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: a.id, nameDe: "Verweigert Kind", nameEn: "Refused child" } })).json;
    const names = [a.nameDe, b.nameDe];
    const before = await treeOf(names);
    await openPoolTree();
    await drag(nameOf(a.id), rowOf(child.id));
    await shown(`.sl-exam-pool-tree li[data-category="${a.id}"] > .sl-exam-tree-message`);
    assert.match(await teacher.page.$eval(`.sl-exam-pool-tree li[data-category="${a.id}"] > .sl-exam-tree-message`, (el) => el.textContent), /under itself/);
    assert.deepEqual(await treeOf(names), before);
  });

  test("tree: cut and paste and Alt+↑ by keyboard", async () => {
    const [a, b, c] = await threeCategories("Tasten");
    const question = await newQuestion({ nameDe: "Ausgeschnitten", nameEn: "Cut" });
    const names = [a.nameDe, b.nameDe, c.nameDe];
    const page = teacher.page;
    await openPoolTree();
    const focus = (id) => page.$eval(`.sl-exam-pool-tree li[data-category="${id}"]`, (li) => li.focus());
    await focus(c.id);
    await page.keyboard.down("Control");
    await page.keyboard.press("x");
    await page.keyboard.up("Control");
    await focus(a.id);
    await page.keyboard.down("Control");
    await page.keyboard.press("v");
    await page.keyboard.up("Control");
    await shown(`.sl-exam-pool-tree li[data-category="${a.id}"] li[data-category="${c.id}"]`);
    assert.deepEqual(await treeOf(names), [[a.nameDe, [[c.nameDe, []]]], [b.nameDe, []]], "C is A's last subcategory");

    await focus(b.id);
    await page.keyboard.down("Alt");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.up("Alt");
    await page.waitForFunction(
      (ids) => {
        const order = [...document.querySelectorAll(".sl-exam-pool-tree > ul > li")].map((li) => li.dataset.category);
        return order.indexOf(ids.b) < order.indexOf(ids.a);
      },
      { timeout: 10000 },
      { a: String(a.id), b: String(b.id) }
    );
    assert.deepEqual(await treeOf(names), [[b.nameDe, []], [a.nameDe, [[c.nameDe, []]]]], "B moved up before A");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.category), String(b.id), "the focus stays on B");

    // A question: cut in the list, pasted on a category. Opened on its
    // category, so the list is not drawn anew under the focus.
    await openPage(page, `/exam/pool?category=${categoryId}`, "#markdown-content");
    const row = `.sl-exam-pool-questions tr[data-question="${question.id}"]`;
    await page.waitForSelector(row, { timeout: 20000 });
    await page.focus(`${row} .sl-exam-pool-name`);
    await page.keyboard.down("Control");
    await page.keyboard.press("x");
    await page.keyboard.up("Control");
    await focus(b.id);
    await page.keyboard.down("Control");
    await page.keyboard.press("v");
    await page.keyboard.up("Control");
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, row);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`)).json.categoryId, b.id);
    await click(page, '.sl-exam-help[data-help="pool-keys"]');
    assert.match(await page.$eval(".sl-exam-pool-tree .sl-exam-help-body:not([hidden])", (el) => el.textContent), /Ctrl\+X/, "the keys are explained behind the tree's question mark");
    await click(page, '.sl-exam-help[data-help="pool-keys"]');
  });

  test("tree: the popup creates a subcategory, renames by a double click, refuses a duplicate in place, and cancels", async () => {
    const [a, b] = await threeCategories("Popup");
    const page = teacher.page;
    await openPoolTree();
    await openMenu(a.id);
    await click(page, inMenu(".sl-exam-tree-add"));
    assert.equal(await page.$(".sl-exam-tree-menu:not([hidden])"), null, "the menu closes with its action");
    await page.waitForSelector(".sl-exam-tree-popup[role=dialog] input[name=nameDe]", { timeout: 5000 });
    await page.type(".sl-exam-tree-popup input[name=nameDe]", "Popup Neu");
    await page.type(".sl-exam-tree-popup input[name=nameEn]", "Popup new");
    await page.keyboard.press("Enter");
    await shown(`.sl-exam-pool-tree li[data-category="${a.id}"] li[role=treeitem]`);
    const created = (await treeOf([a.nameDe]))[0][1];
    assert.deepEqual(created, [["Popup Neu", []]], "the subcategory is A's last");

    await click(page, nameOf(b.id), { count: 2 });
    await page.waitForSelector(".sl-exam-tree-popup input[name=nameDe]", { timeout: 5000 });
    assert.equal(await page.$eval(".sl-exam-tree-popup input[name=nameDe]", (input) => input.value), b.nameDe, "filled with its names");
    await page.$eval(".sl-exam-tree-popup input[name=nameDe]", (input) => {
      input.value = "";
    });
    await page.type(".sl-exam-tree-popup input[name=nameDe]", a.nameDe);
    await click(page, ".sl-exam-tree-popup button[type=submit]");
    await page.waitForFunction(() => document.querySelector(".sl-exam-tree-popup .sl-exam-message")?.textContent, { timeout: 10000 });
    assert.match(await page.$eval(".sl-exam-tree-popup .sl-exam-message", (el) => el.textContent), /already/, "a sibling's name is refused in the popup, which stays open");
    await page.$eval(".sl-exam-tree-popup input[name=nameDe]", (input) => {
      input.value = "";
    });
    await page.type(".sl-exam-tree-popup input[name=nameDe]", "Popup B2");
    await click(page, ".sl-exam-tree-popup button[type=submit]");
    await page.waitForFunction((selector) => document.querySelector(selector)?.textContent.startsWith("Popup B2"), { timeout: 10000 }, nameOf(b.id));

    await openMenu(b.id);
    await click(page, inMenu(".sl-exam-tree-rename"));
    await page.waitForSelector(".sl-exam-tree-popup", { timeout: 5000 });
    await page.type(".sl-exam-tree-popup input[name=nameDe]", "nicht gespeichert");
    await click(page, ".sl-exam-tree-popup .sl-exam-tree-cancel");
    assert.equal(await page.$(".sl-exam-tree-popup"), null, "Cancel closes it");
    assert.equal((await treeOf(["Popup B2"])).length, 1, "and nothing changed");
  });

  test("tree: only an empty category's menu offers Delete, and deleting takes a second click", async () => {
    const [a, b] = await threeCategories("Leer");
    await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: a.id, nameDe: "Leer Kind", nameEn: "Empty child" } });
    const page = teacher.page;
    await openPoolTree();
    const entries = () => page.$$eval(".sl-exam-tree-menu:not([hidden]) [role=menuitem]", (items) => items.map((item) => item.className.match(/sl-exam-tree-(new-question|add|rename|delete)/)[1]));
    await openMenu(a.id);
    assert.deepEqual(await entries(), ["new-question", "add", "rename"], "A holds a subcategory: no Delete");
    await page.keyboard.press("Escape");
    await openMenu(categoryId);
    assert.deepEqual(await entries(), ["new-question", "add", "rename"], "a category with questions: no Delete");
    const texts = await page.$$eval(".sl-exam-tree-menu:not([hidden]) > *", (items) => items.map((item) => item.textContent));
    assert.deepEqual(texts, ["New question", "New subcategory…", "Rename…"], "only its entries, no stray text");
    assert.doesNotMatch(await page.$eval(".sl-exam-tree-menu", (menu) => menu.textContent), /null/);
    await page.mouse.click(1, 1);
    assert.equal(await page.$(".sl-exam-tree-menu:not([hidden])"), null, "a click outside closes the menu");
    await openMenu(b.id);
    assert.deepEqual(await entries(), ["new-question", "add", "rename", "delete"]);
    const bin = inMenu(".sl-exam-tree-delete");
    await confirmByClick(page, bin, { between: (label) => assert.match(label, /^Click again/, "armed, and the menu stays open") });
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, rowOf(b.id));
    assert.deepEqual(await treeOf([b.nameDe]), [], "B is gone");
  });

  test("tree: New question in the menu looks like the other entries, in both themes, and opens the editor", async () => {
    const page = teacher.page;
    await openPoolTree();
    /** The look of New question and New subcategory… in the open menu. */
    const looks = () =>
      page.$$eval(inMenu(":is(.sl-exam-tree-new-question, .sl-exam-tree-add)"), (items) =>
        items.map((item) => {
          const style = getComputedStyle(item);
          return { tag: item.localName, color: style.color, decoration: style.textDecorationLine };
        })
      );
    const setDark = (dark) =>
      page.evaluate((on) => {
        for (const element of document.querySelectorAll("body, #markdown-content")) element.classList.toggle("dark-mode", on);
      }, dark);
    try {
      for (const dark of [false, true]) {
        await setDark(dark);
        await openMenu(categoryId);
        const [newQuestion, newSubcategory] = await looks();
        const theme = dark ? "dark" : "light";
        assert.equal(newQuestion.tag, "button", `${theme}: New question is a button`);
        assert.equal(newQuestion.color, newSubcategory.color, `${theme}: the same colour as New subcategory…`);
        assert.equal(newQuestion.decoration, "none", `${theme}: no underline`);
        assert.equal(newQuestion.decoration, newSubcategory.decoration);
        await page.keyboard.press("Escape");
      }
    } finally {
      await setDark(false);
    }

    await openMenu(categoryId);
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, inMenu(".sl-exam-tree-new-question"))]);
    const opened = new URL(page.url());
    assert.equal(opened.pathname, "/exam/pool/questions/new");
    assert.equal(opened.searchParams.get("category"), String(categoryId));
  });

  test("tree: a long name deep in the tree keeps its menu button in the panel, and the menu works by keyboard", async () => {
    let parentId = null;
    let deepest;
    for (let level = 1; level <= 5; level += 1) {
      const nameDe = level < 5 ? `Tief ${level}` : "Netzwerkprotokollzustandsautomatenübergangstabellenverwaltungsrichtlinienentwurf".padEnd(80, "s");
      const created = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId, nameDe, nameEn: `Deep ${level}` } });
      assert.equal(created.status, 200, JSON.stringify(created.json));
      parentId = created.json.id;
      deepest = created.json;
    }
    assert.equal(deepest.nameDe.length, 80);
    const page = teacher.page;
    await openPoolTree();
    await page.$eval(".sl-exam-pool-tree", (nav) => {
      nav.style.width = "280px";
      nav.style.maxWidth = "280px";
    });
    const button = `${rowOf(deepest.id)} .sl-exam-tree-menu-button`;
    await page.$eval(button, (element) => element.scrollIntoView({ block: "center" }));
    const placed = await page.$eval(button, (element) => {
      const nav = element.closest(".sl-exam-pool-tree");
      const panel = nav.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      return { inside: box.left >= panel.left && box.right <= panel.left + nav.clientWidth && box.width > 0, label: element.getAttribute("aria-label") };
    });
    assert.ok(placed.inside, "the button is fully inside the 280 px panel");
    assert.equal(placed.label, `Actions for ${deepest.nameDe}`);
    await openMenu(deepest.id);
    assert.equal(await page.$eval(button, (element) => element.getAttribute("aria-expanded")), "true");
    await page.keyboard.press("Escape");

    // By keyboard: Enter opens with the first entry focused, ↓ moves, Escape returns to the button, Tab closes.
    await page.$eval(button, (element) => element.focus());
    await page.keyboard.press("Enter");
    await page.waitForSelector(".sl-exam-tree-menu:not([hidden])", { timeout: 5000 });
    const focused = () => page.evaluate(() => document.activeElement?.className ?? "");
    assert.match(await focused(), /sl-exam-tree-new-question/);
    await page.keyboard.press("ArrowDown");
    assert.match(await focused(), /sl-exam-tree-add/);
    await page.keyboard.press("Escape");
    assert.equal(await page.$(".sl-exam-tree-menu:not([hidden])"), null, "Escape closes the menu");
    assert.match(await focused(), /sl-exam-tree-menu-button/, "and the focus is back on the button");
    assert.equal(await page.$eval(button, (element) => element.getAttribute("aria-expanded")), "false");
    await page.keyboard.press("ArrowDown");
    await page.waitForSelector(".sl-exam-tree-menu:not([hidden])", { timeout: 5000 });
    await page.keyboard.press("Tab");
    assert.equal(await page.$(".sl-exam-tree-menu:not([hidden])"), null, "Tab closes it");

    // The Delete key still arms and deletes an empty category, through its menu.
    await page.$eval(`.sl-exam-pool-tree li[data-category="${deepest.id}"]`, (li) => li.focus());
    await page.keyboard.press("Delete");
    assert.match(await page.$eval(inMenu(".sl-exam-tree-delete"), (entry) => entry.textContent), /^Click again/);
    await new Promise((resolve) => setTimeout(resolve, confirmPauseMs));
    await page.keyboard.press("Delete");
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, rowOf(deepest.id));
  });

  test("tree: the former categories page lands on the pool, keeping the course", async () => {
    const year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    const klass = (await fetchAs(teacher, `/exam/api/years/${year.id}/classes`)).json.find((c) => c.courses > 0);
    const courseId = (await fetchAs(teacher, `/exam/api/classes/${klass.id}`)).json.courses[0].id;
    const answer = await openPage(teacher.page, `/exam/pool/categories?course=${courseId}`, "#markdown-content");
    assert.equal(answer.request().redirectChain()[0]?.response()?.status(), 301, "a permanent redirect");
    assert.equal(`${new URL(teacher.page.url()).pathname}${new URL(teacher.page.url()).search}`, `/exam/pool?course=${courseId}`);
    await openPage(teacher.page, `/exam/pool/categories`, ".sl-exam-pool-tree");
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/pool");
    await teacher.page.waitForSelector(".sl-exam-pool-tree", { timeout: 20000 });
  });

  test("the editor names the planned test a save changes, and after saving the test's page shows the edit", async () => {
    const question = await newQuestion({ nameDe: "Nachziehen", nameEn: "Take up" });
    const other = await newQuestion({ nameDe: "Daneben", nameEn: "Beside" });
    const planned = await testOf("Editor: next week", [other.id, question.id]);
    const written = await testOf("Editor: last week", [question.id], { written: true });

    await openPage(teacher.page, `/exam/pool/questions/${question.id}`, ".sl-exam-editor sl-rich-text .sl-rich-text-area");
    const reach = await teacher.page.$eval(".sl-exam-editor-reach", (element) => ({
      pending: element.querySelector("[data-reach=pending]")?.textContent ?? null,
      written: element.querySelector("[data-reach=written]")?.textContent ?? null,
    }));
    assert.match(reach.pending, /^This save also changes: Editor: next week \(/, "the planned test is named before saving");
    assert.doesNotMatch(reach.pending, /last week/, "the written one is not");
    assert.equal(reach.written, "Tests already written keep their version.");

    await click(teacher.page, ".sl-exam-editor-en .sl-rich-text-area");
    await teacher.page.evaluate(() => {
      const texts = document.querySelectorAll(".sl-exam-editor-row:not(.sl-exam-editor-answer) sl-rich-text");
      texts[0].value = "<p>Was ist korrekt?</p>";
      texts[1].value = "<p>What is correct?</p>";
    });
    await Promise.all([
      teacher.page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }),
      click(teacher.page, ".sl-exam-editor-actions button[type=submit]"),
    ]);
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/pool", "a save returns to the pool");
    const texts = async (id) => (await fetchAs(teacher, `/exam/api/tests/${id}`)).json.questions.map((q) => [q.questionId, q.textEn]);
    assert.deepEqual(await texts(planned.id), [[other.id, "<p>What is right?</p>"], [question.id, "<p>What is correct?</p>"]], "taken up at once, same order");
    assert.deepEqual(await texts(written.id), [[question.id, "<p>What is right?</p>"]], "the written test keeps its text");

    await openPage(teacher.page, `/exam/tests/${planned.id}`, ".sl-exam-test-questions > li");
    // The course is held in German, so its page shows the German text.
    assert.match(await teacher.page.$eval(".sl-exam-test-questions", (list) => list.textContent), /Was ist korrekt\?/, "the test's page shows the edit");
    await fetchAs(teacher, `/exam/api/tests/${planned.id}`, { method: "DELETE" });
  });

  test("deleting a question a written test holds, after confirming, leaves that test's page as it was", async () => {
    const question = await newQuestion({ nameDe: "Geschrieben", nameEn: "Written" });
    const other = await newQuestion({ nameDe: "Bleibt", nameEn: "Stays" });
    const written = await testOf("Editor: written, then deleted", [question.id, other.id], { written: true });
    const shown = async () => {
      await openPage(teacher.page, `/exam/tests/${written.id}`, ".sl-exam-test-questions > li");
      return teacher.page.$eval(".sl-exam-test-questions", (list) => list.outerHTML);
    };
    const before = await shown();

    await openPage(teacher.page, `/exam/pool/questions/${question.id}`, "#markdown-content");
    const button = ".sl-exam-editor-lifecycle [data-action=delete]";
    await teacher.page.waitForSelector(button, { timeout: 20000 });
    await Promise.all([
      teacher.page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }),
      confirmByClick(teacher.page, button, { between: (label) => assert.equal(label, "Click again to delete the question; no planned test holds it") }),
    ]);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`)).status, 404, "gone from the pool");
    assert.equal(await shown(), before, "the written test's page is unchanged");
  });

  test("a test whose only question was deleted says so, and its schedule form is closed, at 1280 and 390 px", async () => {
    const question = await newQuestion({ nameDe: "Einzige", nameEn: "Only one" });
    const test = await testOf("Editor: emptied", [question.id]);
    const deleted = await fetchAs(teacher, `/exam/api/pool/questions/${question.id}`, { method: "DELETE", body: { tests: 1 } });
    assert.equal(deleted.status, 200, JSON.stringify(deleted.json));
    const page = teacher.page;
    const before = page.viewport();
    try {
      for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
        await page.setViewport(viewport);
        await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test-empty");
        const state = await page.evaluate(() => {
          const notice = document.querySelector(".sl-exam-test-empty");
          const box = notice.getBoundingClientRect();
          return {
            text: notice.textContent,
            visible: box.width > 0 && box.height > 0,
            fits: notice.scrollWidth <= notice.clientWidth + 1 && box.right <= document.documentElement.clientWidth + 1,
            questions: document.querySelectorAll(".sl-exam-test-questions > li").length,
            schedule: document.querySelector(".sl-exam-sitting-form button[type=submit]")?.disabled ?? null,
          };
        });
        assert.deepEqual(state, { text: "This test has no questions.", visible: true, fits: true, questions: 0, schedule: true }, `${viewport.width}px`);
      }
    } finally {
      await page.setViewport(before ?? { width: 1280, height: 800 });
    }
    await openPage(page, `/exam/tests?course=${course.id}`, "#markdown-content");
    const row = `tr[data-test="${test.id}"]`;
    await page.waitForSelector(row, { timeout: 20000 });
    assert.deepEqual(await page.$eval(`${row} td:nth-child(2)`, (cell) => [cell.textContent, cell.classList.contains("sl-embed-error")]), ["0", true], "the course's list warns of 0 questions");
    await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
  });

  test("a question only written tests hold says just that, and no state of the editor shows null or undefined", async () => {
    const page = teacher.page;
    /** Every text of the editor that reads "null" or "undefined". */
    const stray = () =>
      page.evaluate(() => {
        const walker = document.createTreeWalker(document.querySelector(".sl-exam-editor"), NodeFilter.SHOW_TEXT);
        const found = [];
        while (walker.nextNode()) if (/\b(?:null|undefined)\b/.test(walker.currentNode.textContent)) found.push(walker.currentNode.textContent.trim());
        return found;
      });
    const ready = ".sl-exam-editor sl-rich-text .sl-rich-text-area";

    const written = await newQuestion({ nameDe: "Nur geschrieben", nameEn: "Only written" });
    await testOf("Editor: only written", [written.id], { written: true });
    await openPage(page, `/exam/pool/questions/${written.id}`, ready);
    assert.deepEqual(
      await page.$eval(".sl-exam-editor-reach", (reach) => [...reach.childNodes].map((node) => (node.nodeType === Node.ELEMENT_NODE ? node.dataset.reach : `text: ${node.textContent}`))),
      ["written"],
      "the note about written tests alone"
    );
    assert.deepEqual(await stray(), [], "a question only written tests hold");

    await openPage(page, `/exam/pool/questions/new?category=${categoryId}`, ready);
    assert.deepEqual(await stray(), [], "a new question");
    for (const type of ["multichoiceset", "truefalse", "freetext", "multichoice"]) {
      await page.select("select[name=type]", type);
      assert.deepEqual(await stray(), [], `a new ${type} question`);
    }

    const pending = await newQuestion({ nameDe: "Geplant", nameEn: "Planned" });
    await testOf("Editor: pending", [pending.id]);
    await openPage(page, `/exam/pool/questions/${pending.id}`, ready);
    await page.waitForSelector('.sl-exam-editor-reach [data-reach="pending"]', { timeout: 10000 });
    assert.deepEqual(await stray(), [], "a question with a test not yet begun");

    // A refused save: the German title emptied.
    await page.$eval("input[name=nameDe]", (input) => {
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(page, ".sl-exam-editor-form button[type=submit]");
    await page.waitForSelector(".sl-exam-editor-problems li", { timeout: 10000 });
    assert.deepEqual(await stray(), [], "a refused save");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${pending.id}`)).json.nameDe, "Geplant", "nothing was saved");
  });
});

describe("the question import", () => {
  let student;
  let teacher;
  let course;
  let scratch;

  /** A connection to the run's database beside the instance, for what only the server knows. */
  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  /** A file of `questions` in the category Import-Checks / `sub`, in the format safelearn-questions/1. */
  function questionFile(sub, questions) {
    const block = ({ title, marks = ["x", "x", "-", "-"], hintDe = null, titleEn = `${title} (en)` }) => {
      const correct = marks.filter((mark) => mark === "x").length;
      const answers = (language) => marks.map((mark, index) => `- [${mark === "x" ? "x" : " "}] \`${language}-${index + 1}\``).join("\n");
      return `## ${title}
en: ${titleEn}
type: multichoiceset

### de

Welche Antworten zu ${title} sind richtig? ${hintDe ?? `(${correct} richtige Antworten)`}

${answers("de")}

### en

Which answers about ${title} are right? (${correct} correct answers)

${answers("en")}
`;
    };
    return `---\nformat: safelearn-questions/1\n---\n\n# Import-Checks / ${sub}\nen: Import checks / ${sub}\n\n${questions.map(block).join("\n")}`;
  }

  /** A file's text sent to the import API from inside the page, as the import page sends it. */
  async function sendAs(session, reference, text, name = "questions.md") {
    return session.page.evaluate(
      async (address, text) => {
        const response = await fetch(address, {
          method: "POST",
          credentials: "include",
          headers: { Accept: "application/json", "Content-Type": "text/markdown; charset=utf-8" },
          body: text,
        });
        let json = null;
        try {
          json = await response.json();
        } catch {
          // Not JSON.
        }
        return { status: response.status, json };
      },
      `${applicationUrl}${reference}?name=${encodeURIComponent(name)}`,
      text
    );
  }

  /** The import page with `text` chosen as the file `name`; resolves once the check answered. */
  async function uploadInPage(text, name) {
    const file = path.join(scratch, name);
    writeFileSync(file, text);
    await openPage(teacher.page, `/exam/pool/import`, "#markdown-content");
    const input = await teacher.page.waitForSelector(".sl-exam-import input[type=file]", { timeout: 20000 });
    await input.uploadFile(file);
    await teacher.page.waitForSelector(".sl-exam-import-problem-list, .sl-exam-import-go", { timeout: 20000 });
  }

  const imports = async () => (await fetchAs(teacher, "/exam/api/pool/imports")).json;
  const questionCount = () => database((db) => db.prepare("SELECT COUNT(*) AS n FROM question").get().n);

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course } = await examFixture(teacher));
    scratch = mkdtempSync(path.join(os.tmpdir(), "safelearn-import-"));
  });

  after(() => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  test("no student, and no teacher in student view, reaches the import page, the format description or the import's API", async () => {
    const content = questionFile("Verboten", [{ title: "Verboten" }]);
    const before = questionCount();
    const someQuestion = database((db) => db.prepare("SELECT id FROM question LIMIT 1").get().id);
    const probe = async (session) => {
      const nothing = await fetchAs(session, absent);
      for (const page of ["/exam/pool/import", "/exam/pool/import/format"]) {
        assert.deepEqual(await fetchAs(session, page), nothing, `${page} is not there`);
      }
      assert.equal((await sendAs(session, "/exam/api/pool/imports/check", content)).status, 403, "the check is refused");
      assert.equal((await sendAs(session, "/exam/api/pool/imports", content)).status, 403, "the import is refused");
      for (const [method, reference] of [
        ["GET", "/exam/api/pool/imports"],
        ["DELETE", "/exam/api/pool/imports/1"],
        ["POST", `/exam/api/pool/questions/${someQuestion}/reviewed`],
      ]) {
        assert.equal((await fetchAs(session, reference, { method })).status, 403, `${method} ${reference} is refused`);
      }
    };
    await probe(student);
    await setPreferences(teacher, { vt: 0 });
    try {
      await probe(teacher);
    } finally {
      await setPreferences(teacher, {});
    }
    assert.equal(questionCount(), before, "the pool is unchanged");
  });

  test("a broken file lists its problems with lines and question, ready to copy, and stores nothing", async () => {
    const before = { questions: questionCount(), imports: (await imports()).length };
    const content = questionFile("Kaputt", [{ title: "Falscher Hinweis", hintDe: "(3 richtige Antworten)" }, { title: "Ohne Englisch", titleEn: "" }]);
    await uploadInPage(content, "broken.md");
    const shown = await teacher.page.evaluate(() => ({
      problems: [...document.querySelectorAll(".sl-exam-import-problem-list li")].map((li) => li.textContent),
      importButton: document.querySelector(".sl-exam-import-go") !== null,
      copy: [...document.querySelectorAll(".sl-exam-import-problems button")].map((b) => b.textContent),
    }));
    const line = (needle) => content.slice(0, content.indexOf(needle)).split("\n").length;
    assert.deepEqual(shown, {
      problems: [
        `Line ${line("### de")} (Falscher Hinweis): The German hint says 3, but 2 answers are marked correct.`,
        `Line ${line("en: \n")} (Ohne Englisch): The English title is missing.`,
      ],
      importButton: false,
      copy: ["Copy problems"],
    });
    assert.equal(questionCount(), before.questions, "nothing is stored");
    assert.equal((await imports()).length, before.imports);
  });

  test("a clean file is previewed, imported, and the browser opens with only the unreviewed questions, highlighted", async () => {
    const content = questionFile("Statuscodes", [{ title: "Import eins" }, { title: "Import zwei" }, { title: "Import drei" }]);
    await uploadInPage(content, "statuscodes.md");
    const preview = await teacher.page.evaluate(() => ({
      button: document.querySelector(".sl-exam-import-go").textContent,
      rows: [...document.querySelectorAll(".sl-exam-import-preview tbody tr")].map((tr) => tr.textContent),
      created: [...document.querySelectorAll(".sl-exam-import-preview h3 + ul li")].map((li) => li.textContent),
    }));
    assert.equal(preview.button, "Import 3 questions");
    // Per type: several, one, true/false, free text; then the questions.
    assert.deepEqual(preview.rows, ["Import-Checks / Statuscodes / Import checks / Statuscodesnew30003"]);
    assert.deepEqual(preview.created, ["Import-Checks at the top", "Statuscodes under Import-Checks (new as well)"]);
    assert.equal((await imports()).length, 0, "the preview stores nothing");

    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-import-go")]);
    assert.equal(new URL(teacher.page.url()).search, "?unreviewed=1");
    await teacher.page.waitForSelector(".sl-exam-pool-questions tr.is-unreviewed", { visible: true, timeout: 20000 });
    const browser = await teacher.page.evaluate(() => ({
      filter: document.querySelector(".sl-exam-pool-unreviewed-filter input").checked,
      rows: [...document.querySelectorAll(".sl-exam-pool-questions tbody tr")].map((tr) => [
        tr.querySelector("button").textContent,
        tr.classList.contains("is-unreviewed"),
        tr.querySelector(".sl-exam-pool-badge")?.textContent ?? null,
      ]),
      stripe: getComputedStyle(document.querySelector(".sl-exam-pool-questions tr.is-unreviewed > td")).boxShadow,
    }));
    assert.equal(browser.filter, true, "the filter is on");
    assert.deepEqual(browser.rows, [
      ["Import eins", true, "not reviewed"],
      ["Import zwei", true, "not reviewed"],
      ["Import drei", true, "not reviewed"],
    ]);
    assert.match(browser.stripe, /inset/, "the row carries the stripe");
    const [record] = await imports();
    assert.deepEqual({ fileName: record.fileName, questions: record.questions, unreviewed: record.unreviewed, inUse: record.inUse }, { fileName: "statuscodes.md", questions: 3, unreviewed: 3, inUse: false });
  });

  test("a file with a free-text question is previewed with its type and imported with both model solutions", async () => {
    const content = `---\nformat: safelearn-questions/1\n---\n\n# Import-Checks / Freitext\nen: Import checks / Free text\n\n## Freitext-Import\nen: Free-text import\ntype: freetext\n\n### de\n\nErkläre \`PATCH\`.\n\n#### solution\n\n\`PATCH\` ändert einzelne Felder.\n\n### en\n\nExplain \`PATCH\`.\n\n#### solution\n\n\`PATCH\` changes single fields.\n`;
    await uploadInPage(content, "freetext.md");
    const preview = await teacher.page.evaluate(() => ({
      button: document.querySelector(".sl-exam-import-go").textContent,
      head: [...document.querySelectorAll(".sl-exam-import-preview thead th")].map((th) => th.textContent),
      rows: [...document.querySelectorAll(".sl-exam-import-preview tbody tr")].map((tr) => [...tr.querySelectorAll("td")].slice(-5).map((td) => td.textContent)),
    }));
    assert.equal(preview.button, "Import 1 question");
    assert.equal(preview.head.at(-2), "Free text", "the preview counts the type");
    assert.deepEqual(preview.rows, [["0", "0", "0", "1", "1"]]);
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, ".sl-exam-import-go")]);
    const [listed] = (await fetchAs(teacher, "/exam/api/pool/questions?q=Freitext-Import")).json;
    const stored = (await fetchAs(teacher, `/exam/api/pool/questions/${listed.id}`)).json;
    assert.deepEqual(
      [stored.type, stored.answers, stored.solutionDe, stored.solutionEn],
      ["freetext", [], "<p><code>PATCH</code> ändert einzelne Felder.</p>", "<p><code>PATCH</code> changes single fields.</p>"]
    );
    // Taken back again, so that the checks after this one see the imports as before.
    const [record] = (await imports()).filter((entry) => entry.fileName === "freetext.md");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/imports/${record.id}`, { method: "DELETE" })).status, 200);
  });

  test("Mark as reviewed moves on to the next one, an editor save clears the mark too, and a chosen row shows both", async () => {
    const listed = (await fetchAs(teacher, "/exam/api/pool/questions?unreviewed=1")).json.filter((q) => q.nameDe.startsWith("Import "));
    const [first, second, third] = listed;
    await openPage(teacher.page, `/exam/pool?unreviewed=1&course=${course.id}`, `.sl-exam-pool-questions tr[data-question="${first.id}"]`);
    await click(teacher.page, `.sl-exam-pool-questions tr[data-question="${first.id}"] button`);
    await teacher.page.waitForSelector(".sl-exam-pool-review button", { timeout: 10000 });
    const state = await teacher.page.evaluate((id) => {
      const row = document.querySelector(`.sl-exam-pool-questions tr[data-question="${id}"]`);
      return {
        chosen: row.classList.contains("is-chosen"),
        unreviewed: row.classList.contains("is-unreviewed"),
        banner: document.querySelector(".sl-exam-pool-review p").textContent,
        count: document.querySelector(".sl-exam-pool-count").textContent,
      };
    }, first.id);
    assert.equal(state.chosen && state.unreviewed, true, "chosen and not reviewed at once");
    assert.match(state.banner, /^Imported on \d{2}\.\d{2}\.\d{4} by .+ from statuscodes\.md, not reviewed yet\.$/);
    assert.equal(state.count, "1 question chosen. 1 of 1 chosen question is not reviewed yet.");

    await click(teacher.page, ".sl-exam-pool-review button");
    await teacher.page.waitForFunction((id) => document.querySelector(".sl-exam-pool-question h2")?.textContent === id, { timeout: 10000 }, "Import zwei");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${first.id}`)).json.unreviewed, false);
    assert.equal(await teacher.page.$eval(`.sl-exam-pool-questions tr[data-question="${first.id}"]`, (tr) => tr.classList.contains("is-unreviewed")), false);
    assert.equal(await teacher.page.$eval(".sl-exam-pool-count", (el) => el.textContent), "1 question chosen.");

    const q = (await fetchAs(teacher, `/exam/api/pool/questions/${second.id}`)).json;
    const saved = await fetchAs(teacher, `/exam/api/pool/questions/${second.id}`, {
      method: "PUT",
      body: {
        version: q.version,
        categoryId: q.categoryId,
        type: q.type,
        nameDe: q.nameDe,
        nameEn: q.nameEn,
        textDe: q.textDe,
        textEn: q.textEn,
        answers: q.answers.map(({ textDe, textEn, correct }) => ({ textDe, textEn, correct })),
      },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    assert.equal(saved.json.question.unreviewed, false, "a save is a review");
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${third.id}`)).json.unreviewed, true, "the third still waits");
  });

  test("taking back: refused while a question is in a test, then the questions and created categories go, and the same file is accepted again", async () => {
    const content = questionFile("Zuruecknehmen", [{ title: "Zurück eins" }, { title: "Zurück zwei" }]);
    const imported = await sendAs(teacher, "/exam/api/pool/imports", content, "back.md");
    assert.equal(imported.status, 200, JSON.stringify(imported.json));
    const again = await sendAs(teacher, "/exam/api/pool/imports/check", content, "back.md");
    assert.match(again.json.problems[0].message, /^Exactly this file was imported on .* \(as "back\.md"\)/, "the same file is refused");

    const used = (await fetchAs(teacher, "/exam/api/pool/questions?q=Zur%C3%BCck%20zwei")).json[0];
    const test = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Import: in use", questionIds: [used.id] } });
    assert.equal(test.status, 200, JSON.stringify(test.json));
    const refused = await fetchAs(teacher, `/exam/api/pool/imports/${imported.json.id}`, { method: "DELETE" });
    assert.equal(refused.status, 409);
    assert.equal(refused.json.error, 'This import cannot be taken back: its question "Zurück zwei" is in a test.');
    assert.equal((await imports()).find((record) => record.id === imported.json.id).inUse, true);

    await fetchAs(teacher, `/exam/api/tests/${test.json.id}`, { method: "DELETE" });
    await openPage(teacher.page, `/exam/pool/import`, "#markdown-content");
    const row = `.sl-exam-import-past tr[data-import="${imported.json.id}"]`;
    await teacher.page.waitForSelector(`${row} button`, { timeout: 20000 });
    await click(teacher.page, `${row} button`);
    assert.match(await teacher.page.$eval(`${row} .sl-exam-import-take-back button`, (el) => el.textContent), /^Click again to delete its 2 questions/, "asks by a second click");
    await new Promise((resolve) => setTimeout(resolve, confirmPauseMs));
    await click(teacher.page, `${row} .sl-exam-import-take-back button`);
    await teacher.page.waitForFunction((selector) => !document.querySelector(selector) && document.querySelector(".sl-exam-import"), { timeout: 10000 }, row);
    assert.deepEqual((await fetchAs(teacher, "/exam/api/pool/questions?q=Zur%C3%BCck")).json, [], "its questions are gone");
    const tree = (await fetchAs(teacher, "/exam/api/pool/categories")).json;
    assert.deepEqual(tree.find((node) => node.nameDe === "Import-Checks").children.map((node) => node.nameDe), ["Statuscodes"], "its own category is gone");
    const accepted = await sendAs(teacher, "/exam/api/pool/imports/check", content, "back.md");
    assert.deepEqual(accepted.json.problems, [], "the same file is accepted again");
  });

  test("the downloaded description names the format and lists the current categories", async () => {
    const download = await teacher.page.evaluate(async (address) => {
      const response = await fetch(address, { credentials: "include" });
      return { status: response.status, type: response.headers.get("content-type"), disposition: response.headers.get("content-disposition"), text: await response.text() };
    }, `${applicationUrl}/exam/pool/import/format`);
    assert.equal(download.status, 200);
    assert.equal(download.type, "text/markdown; charset=utf-8");
    assert.equal(download.disposition, 'attachment; filename="safelearn-question-format.md"');
    assert.ok(download.text.includes("format: safelearn-questions/1"));
    assert.ok(download.text.includes("- Import-Checks / Statuscodes — Import checks / Statuscodes"), "the tree as it is now");
    assert.ok(download.text.includes("(2 richtige Antworten)"));
  });
});

// Last in the file: it restarts the instance, and every session has to come
// back through the identity provider afterwards.
describe("online tests: a restart", () => {
  test("a restarted server keeps the attempt, its answers and its browser", async () => {
    const student = await sharedSession("student");
    const teacher = await sharedSession("teacher");
    const { course, questions } = await examFixture(teacher);
    const test = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Restart", questionIds: questions.map((q) => q.id) } })).json;
    await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    const first = writing.questions[0];
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${first.n}`, { method: "PUT", body: { tokens: [first.answers[1].token] } });

    await restartApplication();
    assert.match(applicationOutput(), /Exam module: active/);
    await reauthenticate(student);
    await reauthenticate(teacher);

    const resumed = await fetchAs(student, `/exam/api/attempts/${writing.attempt}`);
    assert.equal(resumed.status, 200, JSON.stringify(resumed.json));
    assert.deepEqual(resumed.json.questions.find((q) => q.n === first.n).chosen, [first.answers[1].token], "the saved answer is there");
    assert.ok(resumed.json.remainingMs > 0 && resumed.json.remainingMs <= writing.remainingMs, "and the time left runs on");
    await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
  });
});

// After the restart above, and restarting twice more: the school's periods
// are read when the module starts (`school-periods`).
describe("the school's periods", () => {
  const schoolList =
    "0=07:05-07:55,1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30," +
    "8=14:35-15:25,9=15:30-16:20,10=16:25-17:15,11=17:20-18:05,12=18:05-18:50,13=19:00-19:45,14=19:45-20:30,15=20:40-21:25,16=21:25-22:10";
  // Two days ahead, so every sitting below is still scheduled and can change.
  const date = viennaLocal(Date.now() + 2 * 24 * 60 * 60 * 1000).date;
  const at = (time) => viennaInstant(date, time).toISOString();
  let teacher;
  let course;
  let questions;
  let byForm;
  let offGrid;

  /** A new test of the GB course with the pool's questions. */
  async function newTest(name) {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.map((q) => q.id) } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json;
  }

  /** The window of each sitting on a page, with the tooltip of its periods if it shows any. */
  async function windows(page, selector) {
    await page.waitForSelector(`${selector} .sl-exam-window`, { timeout: 20000 });
    return page.$$eval(`${selector} .sl-exam-window`, (spans) =>
      spans.map((span) => ({ text: span.textContent, title: span.querySelector(".sl-exam-periods")?.title ?? null }))
    );
  }

  before(async () => {
    teacher = await sharedSession("teacher");
    // The clock-time fields are in the browser's time zone; the periods are Vienna's.
    await teacher.page.emulateTimezone("Europe/Vienna");
    ({ course, questions } = await examFixture(teacher));
  });

  /** Sets the fields of the sitting form named in `values`, each as if typed. */
  const fill = (page, values) =>
    page.$eval(
      ".sl-exam-sitting-form form",
      (form, values) => {
        for (const [name, value] of Object.entries(values)) {
          const field = form.querySelector(`[name=${name}]`);
          field.value = value;
          field.dispatchEvent(new Event(field.tagName === "INPUT" ? "input" : "change"));
          field.dispatchEvent(new Event("change"));
        }
      },
      values
    );
  /** The fields of the sitting form by name, with their values. */
  const fields = (page) =>
    page.$eval(".sl-exam-sitting-form form", (form) =>
      Object.fromEntries([...form.querySelectorAll("sl-date-input[name], sl-period-input, input[name]")].filter((field) => field.type !== "checkbox").map((field) => [field.getAttribute("name"), field.value]))
    );
  const weekday = (time) => new RegExp(`^[A-Z][a-z]{2} ${date.slice(8, 10)}\\.${date.slice(5, 7)}\\. · ${time}$`);

  test("without SCHOOL_PERIODS the form and every start window are in clock times", async () => {
    assert.deepEqual((await fetchAs(teacher, "/exam/api/me")).json.periods, []);
    const plain = await newTest("Periods: none configured");
    const created = await fetchAs(teacher, `/exam/api/tests/${plain.id}/sittings`, { method: "POST", body: { opensAt: at("10:00"), closesAt: at("11:45"), durationMinutes: 15 } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    await openPage(teacher.page, `/exam/tests/${plain.id}`, "#markdown-content");
    const [shown] = await windows(teacher.page, `${sittingRow(created.json.id)}`);
    assert.equal(shown.title, null, "no periods");
    assert.match(shown.text, weekday("start 10:00–11:45"));
    assert.equal(await teacher.page.$(".sl-exam-sitting-form form"), null, "a make-up waits behind its button");
    await planMakeup(teacher.page);
    const form = await teacher.page.$eval(".sl-exam-sitting-form form", (form) => ({
      fields: [...form.querySelectorAll("sl-date-input, input[name], select")].map((input) => input.getAttribute("name")),
      toggle: Boolean(form.querySelector(".sl-exam-sitting-mode")),
    }));
    assert.deepEqual(form.fields.slice(0, 4), ["date", "opensTime", "lengthMinutes", "durationMinutes"], "one date, a start time and a length - a start window never runs across midnight");
    assert.equal(form.fields.includes("period"), false);
    assert.equal(form.toggle, false, "no switch");
    assert.equal(await teacher.page.$(".sl-exam-sitting-form .sl-exam-period-picker"), null, "no list of periods beside the start time");
    await click(teacher.page, ".sl-exam-sitting-form form p > button.sl-exam-action");
    assert.equal(await teacher.page.$(".sl-exam-sitting-form form"), null, "cancel folds the make-up away again");
    assert.ok(await teacher.page.$(".sl-exam-sitting-plan-makeup, .sl-exam-sitting-form .sl-exam-sitting-makeup"), "and offers it again");
  });

  test("without SCHOOL_PERIODS a course's page shows no timetable", async () => {
    await openPage(teacher.page, `/exam/courses/${course.id}`, "sl-exam-course .sl-exam-config");
    assert.equal(await teacher.page.$(".sl-exam-timetable-section"), null);
  });

  test("in clock times a sitting is scheduled by a date, a start time and a length, and an unreadable time or midnight is refused", async () => {
    const fresh = await newTest("Periods: none, by form");
    const page = teacher.page;
    await openPage(page, `/exam/tests/${fresh.id}`, ".sl-exam-sitting-form input[name=opensTime]");
    await fill(page, { date, opensTime: "10.5x", lengthMinutes: "10" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    assert.equal(await page.$eval(".sl-exam-sitting-form input[name=opensTime]", (input) => input.getAttribute("aria-invalid")), "true");
    await fill(page, { opensTime: "23:55", lengthMinutes: "10" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    assert.equal(await page.$eval(".sl-exam-sitting-form input[name=lengthMinutes]", (input) => input.validity.valid), false, "past midnight");
    assert.deepEqual((await fetchAs(teacher, `/exam/api/tests/${fresh.id}`)).json.sittings, [], "nothing is scheduled");
    await fill(page, { opensTime: "10:05", lengthMinutes: "10", durationMinutes: "20" });
    assert.match(await page.$eval(".sl-exam-sitting-summary", (p) => p.textContent), /start 10:05–10:15 · the last attempt ends at 10:35 at the latest$/);
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    await page.waitForSelector(sittingRow(), { timeout: 10000 });
    const [stored] = (await fetchAs(teacher, `/exam/api/tests/${fresh.id}`)).json.sittings;
    assert.deepEqual([stored.opensAt, stored.closesAt, stored.durationS], [at("10:05"), at("10:15"), 1200], "a 20-minute attempt in a 10-minute start window");
  });

  test("without SCHOOL_PERIODS an offline sitting is planned by a date, a start, an end and a duration, with no switch", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "Periods: offline, none configured", durationMinutes: 50, gradebookKind: "test" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    await openPage(teacher.page, `/exam/tests/${created.json.id}`, ".sl-exam-sitting-form input[name=opensTime]");
    const form = await teacher.page.$eval(".sl-exam-sitting-form form", (form) => ({
      fields: [...form.querySelectorAll("sl-date-input, input[name], select")].map((input) => input.getAttribute("name")).filter((name) => name !== null),
      toggle: Boolean(form.querySelector(".sl-exam-sitting-mode")),
      duration: form.querySelector("input[name=durationMinutes]").value,
    }));
    assert.deepEqual(form.fields.slice(0, 4), ["date", "opensTime", "endsTime", "durationMinutes"]);
    assert.equal(form.toggle, false, "no switch to lessons");
    assert.equal(form.duration, "50", "the test's duration");
  });

  test("a malformed SCHOOL_PERIODS switches the module off and the reader keeps serving", async () => {
    await restartApplication({ env: { SCHOOL_PERIODS: "1=8-9" } });
    assert.match(applicationOutput(), /Exam module: disabled - SCHOOL_PERIODS: the entry "1=8-9" is not of the form/);
    await reauthenticate(teacher);
    assert.equal((await fetchAs(teacher, plainPage)).status, 200, "pages are served");
    const me = await fetchAs(teacher, "/exam/api/me");
    assert.ok(me.redirected && !me.servedFrom.startsWith("/exam/"), "the module is not there: /exam/ lands where a path with nothing behind it lands");
  });

  test("with the school's list, /me carries the periods", async () => {
    await restartApplication({ env: { SCHOOL_PERIODS: schoolList } });
    assert.match(applicationOutput(), /Exam module: active/);
    await reauthenticate(teacher);
    const periods = (await fetchAs(teacher, "/exam/api/me")).json.periods;
    assert.equal(periods.length, 17);
    assert.deepEqual(periods[12], { n: 12, start: "18:05", end: "18:50" });
  });

  test("lesson 4, 5 minutes in, for 10 minutes with 20-minute attempts stores 11:00 to 11:10 and shows the latest end 11:30", async () => {
    byForm = await newTest("Periods: by form");
    const page = teacher.page;
    await openPage(page, `/exam/tests/${byForm.id}`, ".sl-exam-sitting-form sl-period-input[name=period]");
    const fresh = await page.$eval(".sl-exam-sitting-form form", (form) => ({
      opensTime: Boolean(form.querySelector("input[name=opensTime]")),
      to: Boolean(form.querySelector("[name=toPeriod]")),
      offset: form.querySelector("input[name=offsetMinutes]").value,
      length: form.querySelector("input[name=lengthMinutes]").value,
      toggle: form.querySelector(".sl-exam-sitting-mode")?.textContent,
    }));
    assert.deepEqual(fresh, { opensTime: false, to: false, offset: "5", length: "10", toggle: "Exact times instead" }, "a new sitting starts with one period, 5 minutes in, for 10 minutes");
    await fill(page, { date, period: "4", offsetMinutes: "5", lengthMinutes: "10", durationMinutes: "20" });
    assert.equal(await periodOf(page, "period"), "4 · 10:55–11:45");
    const chosen = await page.$eval(".sl-exam-sitting-form form", (form) => ({
      max: form.querySelector("input[name=offsetMinutes]").max,
      summary: form.querySelector(".sl-exam-sitting-summary").textContent,
      tooltip: form.querySelector(".sl-exam-sitting-summary .sl-exam-periods")?.title,
    }));
    assert.deepEqual(
      { ...chosen, summary: chosen.summary.replace(/^.*? · lesson/, "lesson") },
      { max: "49", summary: "lesson 4 · start 11:00–11:10 · the last attempt ends at 11:30 at the latest", tooltip: "10:55–11:45" }
    );
    // An offset as long as the period is not inside it.
    await fill(page, { offsetMinutes: "50" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    assert.equal(await page.$eval(".sl-exam-sitting-form input[name=offsetMinutes]", (input) => input.validity.valid), false);
    assert.deepEqual((await fetchAs(teacher, `/exam/api/tests/${byForm.id}`)).json.sittings, [], "nothing is scheduled");
    await fill(page, { offsetMinutes: "5" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    await page.waitForSelector(sittingRow(), { timeout: 10000 });
    const [stored] = (await fetchAs(teacher, `/exam/api/tests/${byForm.id}`)).json.sittings;
    assert.deepEqual([stored.opensAt, stored.closesAt, stored.durationS], [at("11:00"), at("11:10"), 1200]);
  });

  test("the sittings of a test, the list of tests, the live view and the class screen show lesson 4 and the start 11:00–11:10", async () => {
    const [sitting] = (await fetchAs(teacher, `/exam/api/tests/${byForm.id}`)).json.sittings;
    const check = ([shown], where) => {
      assert.match(shown.text, weekday("lesson 4 · start 11:00–11:10"), `${where}: ${shown.text}`);
      assert.equal(shown.title, "10:55–11:45", where);
    };
    await openPage(teacher.page, `/exam/tests/${byForm.id}`, "#markdown-content");
    check(await windows(teacher.page, `${sittingRow(sitting.id)}`), "the sittings of the test");
    await openPage(teacher.page, `/exam/tests?course=${course.id}`, "#markdown-content");
    check(await windows(teacher.page, `tr[data-test="${byForm.id}"]`), "the list of tests");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, "#markdown-content");
    check(await windows(teacher.page, ".sl-exam-live-window"), "the live view");
    assert.equal(await teacher.page.$eval(".sl-exam-live-ends", (el) => el.textContent), "time runs out at 11:30 at the latest");
    // Redrawn every second, the time left changes and the periods stay the same node.
    await teacher.page.$eval(".sl-exam-live-window .sl-exam-periods", (span) => (span.dataset.kept = "1"));
    const before = await teacher.page.$eval(".sl-exam-live-window", (el) => el.textContent);
    await new Promise((resolve) => setTimeout(resolve, 2200));
    const later = await teacher.page.$eval(".sl-exam-live-window", (el) => ({ text: el.textContent, kept: el.querySelector(".sl-exam-periods")?.dataset.kept }));
    assert.notEqual(later.text, before, "the time left counts");
    assert.equal(later.kept, "1", "the tooltip's element stays put");
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/screen`, "sl-exam-live");
    check(await windows(teacher.page, ".sl-exam-screen-window"), "the class screen");
    assert.equal(await teacher.page.$eval(".sl-exam-screen-ends", (el) => el.textContent), "time runs out at 11:30 at the latest");
  });

  test("switching a sitting on periods to exact times and back carries its start window over", async () => {
    const [sitting] = (await fetchAs(teacher, `/exam/api/tests/${byForm.id}`)).json.sittings;
    const page = teacher.page;
    await openPage(page, `/exam/tests/${byForm.id}`, `${sittingRow(sitting.id)} .sl-exam-sitting-edit`);
    await click(page, `${sittingRow(sitting.id)} .sl-exam-sitting-edit`);
    const { date: shownDate, period, offsetMinutes, lengthMinutes } = await fields(page);
    assert.deepEqual({ date: shownDate, period, offsetMinutes, lengthMinutes }, { date, period: "4", offsetMinutes: "5", lengthMinutes: "10" });
    await click(page, ".sl-exam-sitting-form .sl-exam-sitting-mode");
    const exact = await fields(page);
    assert.deepEqual([exact.date, exact.opensTime, exact.lengthMinutes, exact.period], [date, "11:00", "10", undefined]);
    assert.equal(await page.$eval(".sl-exam-sitting-form .sl-exam-sitting-mode", (button) => button.textContent), "Lessons instead");
    await click(page, ".sl-exam-sitting-form .sl-exam-sitting-mode");
    const back = await fields(page);
    assert.deepEqual([back.period, back.offsetMinutes, back.lengthMinutes], ["4", "5", "10"]);
  });

  test("an older sitting from 10:00 to 11:45 opens as lesson 3, 0 minutes and a 105-minute start window", async () => {
    const older = await newTest("Periods: an older sitting");
    const created = await fetchAs(teacher, `/exam/api/tests/${older.id}/sittings`, { method: "POST", body: { opensAt: at("10:00"), closesAt: at("11:45"), durationMinutes: 15 } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const page = teacher.page;
    await openPage(page, `/exam/tests/${older.id}`, "#markdown-content");
    const [shown] = await windows(page, `${sittingRow(created.json.id)}`);
    assert.match(shown.text, weekday("lesson 3 · start 10:00–11:45"), shown.text);
    await click(page, `${sittingRow(created.json.id)} .sl-exam-sitting-edit`);
    const { period, offsetMinutes, lengthMinutes } = await fields(page);
    assert.deepEqual({ period, offsetMinutes, lengthMinutes }, { period: "3", offsetMinutes: "0", lengthMinutes: "105" });
  });

  test("a start window outside every period shows clock times and opens the form in exact times", async () => {
    offGrid = await newTest("Periods: off the grid");
    const created = await fetchAs(teacher, `/exam/api/tests/${offGrid.id}/sittings`, { method: "POST", body: { opensAt: at("07:58"), closesAt: at("08:08"), durationMinutes: 15 } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const page = teacher.page;
    await openPage(page, `/exam/tests/${offGrid.id}`, "#markdown-content");
    const [shown] = await windows(page, `${sittingRow(created.json.id)}`);
    assert.equal(shown.title, null);
    assert.match(shown.text, weekday("start 07:58–08:08"), shown.text);
    await click(page, `${sittingRow(created.json.id)} .sl-exam-sitting-edit`);
    const editing = await fields(page);
    assert.deepEqual([editing.date, editing.opensTime, editing.lengthMinutes], [date, "07:58", "10"]);
    assert.equal(await page.$eval(".sl-exam-sitting-form .sl-exam-sitting-mode", (button) => button.textContent), "Lessons instead");
    // Back to periods: the date and the length stay, 5 minutes into the period a new sitting gets.
    await click(page, ".sl-exam-sitting-form .sl-exam-sitting-mode");
    const periods = await fields(page);
    assert.deepEqual([periods.date, periods.offsetMinutes, periods.lengthMinutes], [date, "5", "10"]);
  });

  /** A new offline test of the GB course, counted as a test, with `minutes` as its duration. */
  async function newOfflineTest(name, minutes) {
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name, durationMinutes: minutes, gradebookKind: "test" } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json;
  }
  /** The plan line of the offline form, without its weekday and date. */
  const planSummary = (page) => page.$eval(".sl-exam-sitting-form .sl-exam-sitting-summary", (p) => p.textContent.replace(/^.*? · /, ""));
  let offlineByLessons;

  test("an offline sitting is planned by start and end lesson; the lessons set the duration and a typed one stays", async () => {
    offlineByLessons = await newOfflineTest("Periods: offline by lessons", 100);
    const page = teacher.page;
    await openPage(page, `/exam/tests/${offlineByLessons.id}`, ".sl-exam-sitting-form sl-period-input[name=fromPeriod]");
    const fresh = await fields(page);
    assert.equal(fresh.offsetMinutes, "0");
    assert.equal(fresh.toPeriod, fresh.fromPeriod, "the same lesson as end lesson");
    assert.equal(fresh.durationMinutes, "100", "the test's duration is proposed, not the lesson's");
    assert.equal(fresh.opensTime, undefined);
    assert.equal(await page.$eval(".sl-exam-sitting-form .sl-exam-sitting-mode", (button) => button.textContent), "Exact times instead");
    await fill(page, { date, fromPeriod: "4", toPeriod: "6" });
    assert.equal((await fields(page)).durationMinutes, "160", "lessons 4 to 6");
    assert.equal(await planSummary(page), "lessons 4–6 · planned 10:55–13:35 · 160 min");
    assert.equal(await page.$eval(".sl-exam-sitting-form .sl-exam-sitting-summary .sl-exam-periods", (span) => span.title), "10:55–13:35");
    await fill(page, { offsetMinutes: "5" });
    assert.equal((await fields(page)).durationMinutes, "155", "five minutes in does not move the end");
    assert.equal(await planSummary(page), "lessons 4–6 · planned 11:00–13:35 · 155 min");
    // A start lesson after the end lesson takes the end lesson along.
    await fill(page, { fromPeriod: "3", toPeriod: "4", offsetMinutes: "0" });
    await fill(page, { fromPeriod: "5" });
    const moved = await fields(page);
    assert.deepEqual([moved.toPeriod, moved.durationMinutes], ["5", "50"]);
    // Minutes as long as the lesson are not inside it.
    await fill(page, { offsetMinutes: "50" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    assert.equal(await page.$eval(".sl-exam-sitting-form input[name=offsetMinutes]", (input) => input.validity.valid), false);
    assert.deepEqual((await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings, [], "nothing is planned");
    // A short test in lesson 2: the lessons give 45 minutes, the teacher types 20.
    await fill(page, { fromPeriod: "2", toPeriod: "2", offsetMinutes: "5" });
    assert.equal((await fields(page)).durationMinutes, "45");
    await fill(page, { durationMinutes: "20" });
    assert.equal(await planSummary(page), "lesson 2 · planned 09:00–09:20 · 20 min");
    await fill(page, { date });
    assert.equal((await fields(page)).durationMinutes, "20", "the date leaves a typed duration");
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    await page.waitForSelector(sittingRow(), { timeout: 10000 });
    const [stored] = (await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings;
    assert.deepEqual([stored.opensAt, stored.closesAt, stored.durationS], [at("09:00"), at("09:20"), 1200]);
    const [shown] = await windows(page, `${sittingRow(stored.id)}`);
    assert.match(shown.text, weekday("lesson 2 · planned 09:00–09:20 · 20 min"), shown.text);
    assert.equal(shown.title, "08:55–09:45");
  });

  test("in clock times an offline sitting has a start, an end and a duration that follow each other, and switching carries the plan over", async () => {
    const [sitting] = (await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings;
    const page = teacher.page;
    await openPage(page, `/exam/tests/${offlineByLessons.id}`, `${sittingRow(sitting.id)} .sl-exam-sitting-edit`);
    await click(page, `${sittingRow(sitting.id)} .sl-exam-sitting-edit`);
    const opened = await fields(page);
    assert.deepEqual([opened.date, opened.fromPeriod, opened.offsetMinutes, opened.toPeriod, opened.durationMinutes], [date, "2", "5", "2", "20"], "the plan opens with its lessons");
    await click(page, ".sl-exam-sitting-form .sl-exam-sitting-mode");
    const exact = await fields(page);
    assert.deepEqual([exact.date, exact.opensTime, exact.endsTime, exact.durationMinutes, exact.fromPeriod], [date, "09:00", "09:20", "20", undefined]);
    await fill(page, { opensTime: "11:00", endsTime: "13:35" });
    assert.equal((await fields(page)).durationMinutes, "155");
    await fill(page, { opensTime: "11:10" });
    const later = await fields(page);
    assert.deepEqual([later.endsTime, later.durationMinutes], ["13:35", "145"], "a later start keeps the end");
    await fill(page, { durationMinutes: "100" });
    assert.equal((await fields(page)).endsTime, "12:50", "a typed duration moves the end");
    await fill(page, { opensTime: "11:00", endsTime: "10:30" });
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    assert.equal(await page.$eval(".sl-exam-sitting-form input[name=endsTime]", (input) => input.validity.valid), false, "an end before the start");
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings[0].opensAt, at("09:00"), "nothing changed");
    await fill(page, { endsTime: "13:35" });
    assert.equal((await fields(page)).durationMinutes, "155");
    await click(page, ".sl-exam-sitting-form .sl-exam-sitting-mode");
    const back = await fields(page);
    assert.deepEqual([back.fromPeriod, back.offsetMinutes, back.toPeriod, back.durationMinutes], ["4", "5", "6", "155"], "11:00 to 13:35 is lessons 4 to 6, 5 minutes in");
    await click(page, ".sl-exam-sitting-form button[type=submit]");
    await page.waitForFunction((selector) => document.querySelector(selector)?.textContent.includes("11:00"), { timeout: 10000 }, `${sittingRow(sitting.id)} .sl-exam-window`);
    const [stored] = (await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings;
    assert.deepEqual([stored.opensAt, stored.durationS], [at("11:00"), 155 * 60]);
  });

  test("a make-up proposes the first sitting's duration and shows it", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${offlineByLessons.id}`, ".sl-exam-sitting-form");
    await planMakeup(page);
    await page.waitForSelector(".sl-exam-sitting-form sl-period-input[name=fromPeriod]", { timeout: 10000 });
    const proposed = await fields(page);
    assert.equal(proposed.durationMinutes, "155", "the first sitting's, not the test's 100");
    assert.equal(proposed.offsetMinutes, "0");
    assert.equal(await page.$eval(".sl-exam-sitting-form .sl-exam-earlier-durations", (p) => p.textContent), "Earlier sittings: sitting 155 min");
    await click(page, ".sl-exam-sitting-form form p > button.sl-exam-action");
  });

  test("a planned offline sitting shows its lessons, its planned times and its duration, in English and in German, and one off the lessons its clock times", async () => {
    const long = await newOfflineTest("Periods: offline display", 100);
    const planned = await fetchAs(teacher, `/exam/api/tests/${long.id}/sittings`, { method: "POST", body: { opensAt: at("10:55"), durationMinutes: 160 } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    const offGridTest = await newOfflineTest("Periods: offline off the lessons", 50);
    const early = await fetchAs(teacher, `/exam/api/tests/${offGridTest.id}/sittings`, { method: "POST", body: { opensAt: at("07:58") } });
    assert.equal(early.status, 200, JSON.stringify(early.json));
    const page = teacher.page;
    const germanDay = `^[A-Z][a-z]\\. ${date.slice(8, 10)}\\.${date.slice(5, 7)}\\. · `;
    try {
      const where = [
        [`/exam/tests/${long.id}`, `${sittingRow(planned.json.id)}`, "the sittings of the test"],
        [`/exam/tests?course=${course.id}`, `tr[data-test="${long.id}"]`, "the list of tests"],
        [`/exam/sittings/${planned.json.id}/live`, ".sl-exam-live-window", "the attendance page"],
      ];
      for (const [reference, selector, label] of where) {
        await openPage(page, reference, "#markdown-content");
        const [shown] = await windows(page, selector);
        assert.match(shown.text, weekday("lessons 4–6 · planned 10:55–13:35 · 160 min"), `${label}: ${shown.text}`);
        assert.equal(shown.title, "10:55–13:35", label);
      }
      await openPage(page, `/exam/tests/${offGridTest.id}`, "#markdown-content");
      const [off] = await windows(page, `${sittingRow(early.json.id)}`);
      assert.match(off.text, weekday("planned 07:58–08:48 · 50 min"), off.text);
      assert.equal(off.title, null, "no lesson");
      await click(page, `${sittingRow(early.json.id)} .sl-exam-sitting-edit`);
      const editing = await fields(page);
      assert.deepEqual([editing.opensTime, editing.endsTime, editing.durationMinutes], ["07:58", "08:48", "50"], "a plan off the lessons opens in clock times");

      await setPreferences(teacher, { lang: "de" });
      for (const [reference, selector, label] of where) {
        await openPage(page, reference, "#markdown-content");
        const [shown] = await windows(page, selector);
        assert.match(shown.text, new RegExp(`${germanDay}4\\.–6\\. EH · geplant 10:55–13:35 · 160 Min$`), `${label}: ${shown.text}`);
        assert.equal(shown.title, "10:55–13:35", label);
      }
      const [short] = (await fetchAs(teacher, `/exam/api/tests/${offlineByLessons.id}`)).json.sittings;
      await fetchAs(teacher, `/exam/api/sittings/${short.id}`, { method: "PUT", body: { opensAt: at("09:00"), durationMinutes: 20 } });
      await openPage(page, `/exam/tests/${offlineByLessons.id}`, "#markdown-content");
      const [shortShown] = await windows(page, `${sittingRow(short.id)}`);
      assert.match(shortShown.text, new RegExp(`${germanDay}2\\. EH · geplant 09:00–09:20 · 20 Min$`), shortShown.text);
      assert.equal(shortShown.title, "08:55–09:45");
    } finally {
      await setPreferences(teacher, {});
    }
  });
});

// After the periods, whose instance it keeps: the lessons of a course in its page and in the sitting forms.
describe("a course's timetable", () => {
  const periodList =
    "0=07:05-07:55,1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30," +
    "8=14:35-15:25,9=15:30-16:20,10=16:25-17:15,11=17:20-18:05,12=18:05-18:50,13=19:00-19:45,14=19:45-20:30,15=20:40-21:25,16=21:25-22:10";
  const periods = parsePeriods(periodList);
  /** A colleague the directory does not know, so every page names them by username. */
  const colleague = "tt-colleague";
  const form = ".sl-exam-sitting-form form";
  // The Monday at least a week ahead, with its week: every lesson of it is still to come.
  // Moved on in `before` past a week the school has off in part (`school-calendar`).
  let monday = viennaLocal(Date.now() + 7 * 24 * 60 * 60 * 1000).date;
  while (weekdayOf(monday) !== 1) monday = nextDate(monday);
  let [tuesday, wednesday] = [nextDate(monday), nextDate(nextDate(monday))];
  let teacher;
  let page;
  let klass;
  let wmc;
  let dbi;
  let bare;
  let questions;

  /** The teacher's own lessons in `course`, each `[weekday, period, label?]`. */
  async function setOwn(course, ...lessons) {
    await setOwnLessons(teacher, course.id, lessons.map(([weekday, period, label]) => ({ weekday, period, label })));
  }
  /** The colleague's, beside the instance: no route sets another teacher's. */
  function setColleagues(course, ...lessons) {
    const { db } = openDatabase(run.databasePath);
    try {
      enterLessons(db, course.id, colleague, lessons.map(([weekday, period, label]) => ({ weekday, period, label })), periods);
    } finally {
      db.close();
    }
  }
  const standard = async () => {
    await setOwn(wmc, [1, 2], [1, 3], [2, 1, "POSE"]);
    setColleagues(wmc, [2, 5]);
    setColleagues(dbi, [1, 4]);
  };
  const ownLessons = async (course) => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.lessons.filter((lesson) => lesson.mine).map((lesson) => [lesson.weekday, lesson.period, lesson.label]);

  async function newTest(course, name, offlineMinutes = null) {
    const [path, body] = offlineMinutes === null ? ["tests", { name, questionIds: questions.map((q) => q.id) }] : ["offline-tests", { name, durationMinutes: offlineMinutes, gradebookKind: "test" }];
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/${path}`, { method: "POST", body });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json;
  }
  const setDate = (value) =>
    page.$eval(
      `${form} sl-date-input[name=date]`,
      (field, value) => {
        field.value = value;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      },
      value
    );
  const type = (name, value) =>
    page.$eval(
      `${form} input[name=${name}]`,
      (field, value) => {
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      },
      value
    );
  const valueOf = (name) => page.$eval(`${form} [name=${name}]`, (field) => field.value);
  const note = () => page.$eval(`${form} .sl-exam-sitting-lesson`, (span) => ({ text: span.querySelector(".sl-exam-lesson-title, .sl-exam-quiet")?.textContent ?? "", mark: span.querySelector("[data-mark]")?.dataset.mark ?? null }));
  const summary = () => page.$eval(`${form} .sl-exam-sitting-summary`, (p) => p.textContent.replace(/^.*? · (?=lesson|start|planned)/, ""));
  /** The month the open calendar shows: its own days with a mark, as `{ day: { tone, title, label } }`. */
  async function markedDays() {
    await click(page, `${form} sl-date-input .sl-date-input-toggle`);
    const marked = await page.$$eval(`${form} sl-date-input .sl-date-input-grid button:not(.is-other-month)`, (days) =>
      Object.fromEntries(days.filter((day) => day.dataset.mark).map((day) => [day.dataset.day, { tone: day.dataset.mark, title: day.title, label: day.getAttribute("aria-label"), dot: getComputedStyle(day, "::after").width }]))
    );
    await page.keyboard.press("Escape");
    return marked;
  }
  /**
   * Every day of the month of `date` that `toneOf` gives a tone for its
   * weekday; `off` for one the whole-day entries of `timeOff` take off
   * (`school-calendar`): the year's public holidays are filled in.
   */
  const expectedTones = (date, toneOf, timeOff = []) => {
    const tones = {};
    for (let day = `${date.slice(0, 8)}01`; day.slice(0, 7) === date.slice(0, 7); day = nextDate(day)) {
      const tone = day >= currentYear.startsOn && day <= currentYear.endsOn ? toneOf[weekdayOf(day)] : undefined;
      if (tone) tones[day] = offAt(timeOff, day) ? "off" : tone;
    }
    return tones;
  };
  const tones = (marked) => Object.fromEntries(Object.entries(marked).map(([day, { tone }]) => [day, tone]));

  before(async () => {
    teacher = await sharedSession("teacher");
    page = teacher.page;
    await page.emulateTimezone("Europe/Vienna");
    const fixture = await examFixture(teacher);
    questions = fixture.questions;
    if ((await fetchAs(teacher, "/exam/api/me")).json.periods.length === 0) {
      await restartApplication({ env: { SCHOOL_PERIODS: periodList } });
      await reauthenticate(teacher);
    }
    // The instance was restarted, here or by the checks before; the admin's session ended with it.
    await reauthenticate(await sharedSession("admin"));
    const created = await createClassFor(teacher, fixture.year.id, { name: "8XTT", students: [gbOther] });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    klass = created.json;
    seedTeacher(klass.id, colleague);
    const newCourse = async (subject) => (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject, language: "de" } })).json;
    [wmc, dbi, bare] = [await newCourse("WMC"), await newCourse("DBI"), await newCourse("NVS")];
    // A week whose Monday to Thursday the school has on (its public holidays are filled in), still in the school year.
    const { entries } = (await fetchAs(teacher, `/exam/api/calendar?year=${fixture.year.id}`)).json;
    const offDuring = (day) => [0, 1, 2, 3].some((ahead) => {
      let date = day;
      for (let step = 0; step < ahead; step++) date = nextDate(date);
      return offAt(entries, date) !== null;
    });
    while (offDuring(monday)) for (let step = 0; step < 7; step++) monday = nextDate(monday);
    [tuesday, wednesday] = [nextDate(monday), nextDate(nextDate(monday))];
  });

  test("on the course's page a lesson is ticked with the teacher preselected, named, shared with a colleague and unticked, each saved on its own and undone", async () => {
    await setOwn(wmc);
    setColleagues(wmc, [2, 5]);
    const me = teacher.username.toLowerCase();
    const cell = (weekday, n) => `.sl-exam-timetable tr[data-period="${n}"] td[data-weekday="${weekday}"]`;
    const tick = (weekday, n) => `${cell(weekday, n)} .sl-exam-timetable-cell > label > input`;
    const label = (weekday, n) => `${cell(weekday, n)} .sl-exam-timetable-label`;
    const chooser = (weekday, n) => `${cell(weekday, n)} .sl-exam-timetable-teachers`;
    const choice = (weekday, n, username) => `${cell(weekday, n)} .sl-exam-timetable-choices input[data-username="${username}"]`;
    const stored = async () => (await fetchAs(teacher, `/exam/api/courses/${wmc.id}`)).json.lessons.map((lesson) => [lesson.weekday, lesson.period, lesson.label, lesson.teachers.map((each) => each.username).join("+")]);
    const saved = (expected) => eventually(stored, expected);
    const status = () => eventually(() => page.$eval("sl-exam-course .sl-exam-save-status", (el) => el.dataset.state), "saved");
    const undo = async (text) => {
      const notice = ".sl-exam-undo-notice:last-child";
      await page.waitForSelector(notice, { timeout: 10000 });
      assert.equal(await page.$eval(`${notice} .sl-exam-undo-text`, (span) => span.textContent), text);
      await click(page, `${notice} .sl-exam-undo`);
    };
    const open = () => openPage(page, `/exam/courses/${wmc.id}`, ".sl-exam-timetable");
    const both = [me, colleague].sort().join("+");
    await open();
    const grid = await page.$eval(".sl-exam-timetable", (table) => ({
      head: [...table.querySelectorAll("thead th")].map((th) => th.textContent),
      rows: table.querySelectorAll("tbody tr").length,
      second: table.querySelector('tr[data-period="2"] th').textContent.replace(/\s+/g, " ").trim(),
      name: table.querySelector('tr[data-period="2"] td[data-weekday="1"] input').getAttribute("aria-label"),
      five: table.querySelector('tr[data-period="5"] td[data-weekday="2"] .sl-exam-timetable-teachers').textContent,
      labels: [...table.querySelectorAll(".sl-exam-timetable-label")].filter((field) => field.checkVisibility()).length,
    }));
    assert.deepEqual(grid, { head: ["Lesson", "Mon", "Tue", "Wed", "Thu", "Fri"], rows: 17, second: "2 08:55–09:45", name: "Monday, lesson 2", five: colleague, labels: 1 }, "a colleague's lesson is ticked and names them");

    await click(page, tick(1, 2));
    assert.deepEqual(await saved([[1, 2, null, me], [2, 5, null, colleague]]), [[1, 2, null, me], [2, 5, null, colleague]], "ticking preselects the teacher");
    assert.equal(await status(), "saved");
    assert.equal(await page.$eval(`${cell(1, 2)} .sl-exam-timetable-missing`, (note) => note.textContent), "");
    // By keyboard.
    await page.focus(tick(2, 1));
    await page.keyboard.press("Space");
    await saved([[1, 2, null, me], [2, 1, null, me], [2, 5, null, colleague]]);
    assert.equal(await page.$eval(label(2, 1), (field) => field.placeholder), "WMC", "the subject, while it is empty");
    await page.type(label(2, 1), "POSE");
    await page.keyboard.press("Enter");
    await saved([[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]]);

    // A colleague added, by keyboard: the list opens from its button, Escape closes it and returns the focus.
    await page.focus(chooser(2, 1));
    await page.keyboard.press("Enter");
    assert.equal(await page.$eval(chooser(2, 1), (button) => button.getAttribute("aria-expanded")), "true");
    const labels = await page.$$eval(`${cell(2, 1)} .sl-exam-timetable-choices input`, (boxes) => boxes.map((box) => box.getAttribute("aria-label")));
    assert.ok(labels.includes(`${colleague} – Tuesday, lesson 1`), labels.join(" | "));
    assert.ok(await page.$eval(choice(2, 1, me), (box) => box.checked && document.activeElement?.closest(".sl-exam-timetable-choices") !== null), "checked, and the focus in the list");
    await page.focus(choice(2, 1, colleague));
    await page.keyboard.press("Space");
    assert.deepEqual(await saved([[1, 2, null, me], [2, 1, "POSE", both], [2, 5, null, colleague]]), [[1, 2, null, me], [2, 1, "POSE", both], [2, 5, null, colleague]]);
    await page.keyboard.press("Escape");
    assert.deepEqual(
      await page.$eval(chooser(2, 1), (button) => [document.querySelector(".sl-exam-timetable-box") === null, document.activeElement === button, button.getAttribute("aria-expanded")]),
      [true, true, "false"]
    );
    assert.ok((await page.$eval(chooser(2, 1), (button) => button.textContent)).includes(colleague), "both names readable in the cell");
    await undo("Teachers changed: Tuesday, lesson 1");
    assert.deepEqual(await saved([[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]]), [[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]], "undone: the colleague is off again");

    // Unticked and undone: back with its name and teacher.
    await page.waitForSelector(tick(2, 1));
    await click(page, tick(2, 1));
    await saved([[1, 2, null, me], [2, 5, null, colleague]]);
    await undo("Lesson removed: Tuesday, lesson 1");
    assert.deepEqual(await saved([[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]]), [[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]]);

    // Choosing nobody saves nothing and says so; unticking removes the lesson.
    await open();
    assert.equal(await page.$eval(label(2, 1), (field) => field.value), "POSE");
    await click(page, chooser(2, 1));
    await click(page, choice(2, 1, me));
    assert.equal(await page.$eval(`${cell(2, 1)} .sl-exam-timetable-missing`, (note) => note.textContent), "Teacher missing");
    await page.keyboard.press("Escape");
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(await stored(), [[1, 2, null, me], [2, 1, "POSE", me], [2, 5, null, colleague]], "the stored lesson keeps its teacher");
    await click(page, tick(2, 1));
    await saved([[1, 2, null, me], [2, 5, null, colleague]]);
    await setOwn(wmc);
    setColleagues(wmc);
  });

  test("an admin not entered in the class ticks a lesson for its teachers: nobody preselected, a teacher missing, saved once one is chosen", async () => {
    await setOwn(wmc);
    setColleagues(wmc);
    const admin = await sharedSession("admin");
    const adminName = admin.username.toLowerCase();
    const cell = '.sl-exam-timetable tr[data-period="10"] td[data-weekday="1"]';
    const stored = async () => (await fetchAs(teacher, `/exam/api/courses/${wmc.id}`)).json.lessons.map((lesson) => [lesson.weekday, lesson.period, lesson.teachers.map((each) => each.username).join("+")]);
    await openPage(admin.page, `/exam/courses/${wmc.id}`, ".sl-exam-timetable");
    await click(admin.page, `${cell} .sl-exam-timetable-cell > label > input`);
    assert.deepEqual(
      await admin.page.$eval(cell, (td) => [td.querySelector(".sl-exam-timetable-missing").textContent, td.querySelector(".sl-exam-timetable-teachers").textContent]),
      ["Teacher missing", "Choose a teacher"]
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.deepEqual(await stored(), [], "nothing is saved without a teacher");
    await click(admin.page, `${cell} .sl-exam-timetable-teachers`);
    const offered = await admin.page.$$eval(`${cell} .sl-exam-timetable-choices input`, (boxes) => boxes.map((box) => box.dataset.username));
    assert.ok(offered.includes(colleague) && offered.includes(teacher.username.toLowerCase()) && !offered.includes(adminName), offered.join(", "));
    await click(admin.page, `${cell} .sl-exam-timetable-choices input[data-username="${colleague}"]`);
    assert.deepEqual(await eventually(stored, [[1, 10, colleague]]), [[1, 10, colleague]], "the colleague's, not the admin's");
    await setOwn(wmc);
    setColleagues(wmc);
  });

  test("a refused change puts the cell back and says why, and a closed year's timetable cannot be changed", async () => {
    await setOwn(wmc, [1, 2]);
    // The course's page with its answers changed on the way: the server's own refusals are the unit checks'.
    const patched = await page.evaluateOnNewDocument(() => {
      const original = window.fetch;
      window.fetch = async (url, options) => {
        if (options?.method === "PUT" && /\/lessons\/\d+\/\d+$/.test(String(url))) return new Response(JSON.stringify({ error: "Refused for the check." }), { status: 400 });
        return original(url, options);
      };
    });
    const monday3 = '.sl-exam-timetable tr[data-period="3"] td[data-weekday="1"] input[type=checkbox]';
    try {
      await openPage(page, `/exam/courses/${wmc.id}`, ".sl-exam-timetable");
      await click(page, monday3);
      assert.equal(await eventually(() => page.$eval(monday3, (tick) => tick.checked), false), false);
      assert.match(await eventually(() => page.$$eval(".sl-exam-reason", (reasons) => reasons.map((reason) => reason.textContent).join(" ")), (text) => text.includes("Refused")), /Refused for the check\./);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(patched.identifier);
    }
    const closed = await page.evaluateOnNewDocument((id) => {
      const original = window.fetch;
      window.fetch = async (url, options) => {
        const response = await original(url, options);
        if (!String(url).endsWith(`/exam/api/courses/${id}`)) return response;
        const course = await response.json();
        course.year.closed = true;
        return new Response(JSON.stringify(course), { status: 200 });
      };
    }, wmc.id);
    try {
      await openPage(page, `/exam/courses/${wmc.id}`, ".sl-exam-timetable");
      const inputs = await page.$$eval(".sl-exam-timetable input", (all) => ({ ticked: all.filter((input) => input.checked).length, enabled: all.filter((input) => !input.disabled).length }));
      assert.deepEqual(inputs, { ticked: 1, enabled: 0 });
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(closed.identifier);
      // The page itself still has the changed fetch, which the checks after this one request through.
      await openPage(page, `/exam/courses/${wmc.id}`, ".sl-exam-timetable");
    }
  });

  test("the date picker marks the days with a lesson, strongly the own and quietly a colleague's, within the school year and in both modes", async () => {
    await setOwn(wmc, [1, 2], [1, 3], [4, 5]);
    setColleagues(wmc, [2, 5]);
    const marking = await newTest(wmc, "Timetable: marks");
    const { timeOff } = (await fetchAs(teacher, `/exam/api/tests/${marking.id}`)).json.course;
    await openPage(page, `/exam/tests/${marking.id}`, `${form} sl-period-input[name=period]`);
    await setDate(monday);
    const expected = expectedTones(monday, { 1: "own", 2: "other", 4: "own" }, timeOff);
    const marked = await markedDays();
    assert.deepEqual(tones(marked), expected);
    assert.equal(marked[monday].title, "WMC: lessons 2, 3");
    assert.ok(marked[monday].label.startsWith("Monday, ") && marked[monday].label.endsWith(", WMC: lessons 2, 3"), marked[monday].label);
    assert.equal(marked[monday].dot, "8px");
    const aTuesday = Object.keys(expected).find((day) => expected[day] === "other");
    assert.equal(marked[aTuesday].title, `WMC (${colleague}): lesson 5`);

    // A day without a mark is taken like any other.
    await click(page, `${form} sl-date-input .sl-date-input-toggle`);
    await click(page, `${form} sl-date-input button[data-day="${wednesday}"]`);
    assert.equal(await valueOf("date"), wednesday);
    await click(page, `${form} .sl-exam-sitting-mode`);
    assert.deepEqual(tones(await markedDays()), expectedTones(wednesday, { 1: "own", 2: "other", 4: "own" }, timeOff), "in clock times too");

    await setDate("2027-08-10");
    assert.deepEqual(await markedDays(), {}, "after the school year");
    await setDate(currentYear.endsOn);
    assert.deepEqual(tones(await markedDays()), expectedTones(currentYear.endsOn, { 1: "own", 2: "other", 4: "own" }, timeOff), "only up to its last day");
  });

  test("an online sitting proposes the next own lesson, and its period is picked from the day's timetable", async () => {
    await standard();
    const online = await newTest(wmc, "Timetable: online");
    const { lessons, timeOff } = (await fetchAs(teacher, `/exam/api/tests/${online.id}`)).json.course;
    await openPage(page, `/exam/tests/${online.id}`, `${form} sl-period-input[name=period]`);
    const proposed = defaultStart(periods, new Date(), lessons, timeOff);
    assert.deepEqual([await valueOf("date"), await valueOf("period"), await valueOf("offsetMinutes"), await valueOf("lengthMinutes")], [proposed.date, String(proposed.n), "5", "10"]);
    assert.equal((await note()).mark, "own");
    assert.equal((await periodRows(page, "period")).find((row) => row.chosen).mark, "own", "the list is the proposed day's from the start");

    await setDate(monday);
    await choosePeriod(page, "period", 4);
    assert.deepEqual(await note(), { text: "no lesson of WMC", mark: null });
    const rows = await periodRows(page, "period");
    assert.equal(rows.length, 17);
    assert.deepEqual(rows[2], { n: 2, times: "08:55–09:45", lesson: "WMC", mark: "own", others: [], chosen: false });
    assert.deepEqual(rows[3], { n: 3, times: "10:00–10:50", lesson: "WMC", mark: "own", others: [], chosen: false });
    assert.deepEqual(rows[4], { n: 4, times: "10:55–11:45", lesson: null, mark: null, others: [`DBI (${colleague})`], chosen: true });
    assert.deepEqual(rows[5], { n: 5, times: "11:50–12:40", lesson: null, mark: null, others: [], chosen: false });
    await choosePeriod(page, "period", 2);
    assert.equal(await periodOf(page, "period"), "2 · 08:55–09:45");
    assert.match(await summary(), /^lesson 2 · start 09:00–09:10/);
    assert.deepEqual(await note(), { text: "WMC", mark: "own" });

    await setDate(tuesday);
    const tuesdays = await periodRows(page, "period");
    assert.deepEqual([tuesdays[1].lesson, tuesdays[1].mark], ["POSE", "own"], "by its display name");
    assert.deepEqual([tuesdays[5].lesson, tuesdays[5].mark], [`WMC (${colleague})`, "other"]);
    assert.deepEqual(await note(), { text: "no lesson of WMC", mark: null }, "the note follows the date");
    await choosePeriod(page, "period", 1);
    assert.deepEqual(await note(), { text: "POSE", mark: "own" });
    assert.equal((await markedDays())[tuesday]?.title ?? "another month", `POSE: lesson 1 · WMC (${colleague}): lesson 5`);

    // By keyboard: two rows down, Escape, and a number typed.
    const toggle = `${form} sl-period-input[name=period] .sl-exam-period-toggle`;
    const focusedOn = () => page.evaluate(() => [document.activeElement.className, document.activeElement.dataset.period ?? null]);
    await page.focus(toggle);
    await page.keyboard.press("Enter");
    assert.deepEqual(await focusedOn(), ["sl-exam-period-row", "1"], "opened on the chosen row");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.equal(await valueOf("period"), "3");
    assert.match((await focusedOn())[0], /sl-exam-period-toggle/);
    assert.equal(await page.$eval(toggle, (button) => button.getAttribute("aria-expanded")), "false");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    assert.equal((await focusedOn())[1], "12");
    await page.keyboard.press("End");
    assert.equal((await focusedOn())[1], "16");
    await page.keyboard.press("Escape");
    assert.equal(await valueOf("period"), "3", "Escape chooses nothing");
    assert.match((await focusedOn())[0], /sl-exam-period-toggle/);

    // Renaming redraws the page from the answer of the save; the lessons stay.
    await renameTest(page, "Timetable: online, renamed");
    await page.waitForSelector(`${form} sl-period-input[name=period]`);
    await setDate(monday);
    assert.equal((await periodRows(page, "period"))[2].mark, "own");

    // Outside the lessons a sitting is scheduled as before.
    await setDate(wednesday);
    await choosePeriod(page, "period", 4);
    assert.ok((await periodRows(page, "period")).every((row) => row.mark === null));
    await click(page, `${form} button[type=submit]`);
    await page.waitForSelector(sittingRow(), { timeout: 10000 });
    const [stored] = (await fetchAs(teacher, `/exam/api/tests/${online.id}`)).json.sittings;
    assert.equal(stored.opensAt, viennaInstant(wednesday, "11:00").toISOString());
  });

  test("an offline sitting proposes the next own lesson with the test's duration, and the end lesson's list starts at the start lesson", async () => {
    await standard();
    const offline = await newTest(wmc, "Timetable: offline", 20);
    const { lessons, timeOff } = (await fetchAs(teacher, `/exam/api/tests/${offline.id}`)).json.course;
    await openPage(page, `/exam/tests/${offline.id}`, `${form} sl-period-input[name=fromPeriod]`);
    const proposed = defaultPeriods(periods, new Date(), lessons, timeOff);
    assert.deepEqual(
      await Promise.all(["date", "fromPeriod", "toPeriod", "offsetMinutes", "durationMinutes"].map(valueOf)),
      [proposed.date, String(proposed.from), String(proposed.from), "0", "20"]
    );
    await setDate(monday);
    assert.equal(await valueOf("durationMinutes"), "20", "the date leaves the duration");
    await choosePeriod(page, "fromPeriod", 2);
    assert.deepEqual(await note(), { text: "WMC", mark: "own" });
    const ends = await periodRows(page, "toPeriod");
    assert.deepEqual([ends[0].n, ends.length, ends[1].mark, ends[2].others], [2, 15, "own", [`DBI (${colleague})`]]);
    await choosePeriod(page, "toPeriod", 3);
    assert.equal(await valueOf("durationMinutes"), "115");
    assert.equal(await summary(), "lessons 2–3 · planned 08:55–10:50 · 115 min");
    await choosePeriod(page, "fromPeriod", 4);
    assert.deepEqual([await valueOf("toPeriod"), await valueOf("durationMinutes")], ["4", "50"], "the end lesson is taken along");
    assert.deepEqual(await note(), { text: "no lesson of WMC", mark: null });
  });

  test("beside a start time the day's periods write their start, online and offline, and typing still works", async () => {
    await standard();
    const pick = async (n) => {
      await click(page, `${form} .sl-exam-period-picker > button`);
      await click(page, `${form} .sl-exam-period-picker .sl-exam-period-row[data-period="${n}"]`);
    };
    const online = await newTest(wmc, "Timetable: clock, online");
    await openPage(page, `/exam/tests/${online.id}`, `${form} .sl-exam-sitting-mode`);
    await click(page, `${form} .sl-exam-sitting-mode`);
    await setDate(monday);
    await type("opensTime", "11:07");
    await click(page, `${form} .sl-exam-period-picker > button`);
    const row = await page.$eval(`${form} .sl-exam-period-row[data-period="2"]`, (element) => [element.querySelector("[data-mark]").dataset.mark, element.querySelector(".sl-exam-lesson-title").textContent]);
    assert.deepEqual(row, ["own", "WMC"]);
    await click(page, `${form} .sl-exam-period-row[data-period="2"]`);
    assert.equal(await valueOf("opensTime"), "08:55");
    assert.match(await summary(), /start 08:55–09:05/);
    await type("opensTime", "07:58");
    assert.match(await summary(), /start 07:58–08:08/);

    const offline = await newTest(wmc, "Timetable: clock, offline", 50);
    await openPage(page, `/exam/tests/${offline.id}`, `${form} .sl-exam-sitting-mode`);
    await click(page, `${form} .sl-exam-sitting-mode`);
    await setDate(monday);
    await type("opensTime", "11:00");
    await type("endsTime", "13:35");
    await pick(3);
    assert.deepEqual([await valueOf("opensTime"), await valueOf("endsTime"), await valueOf("durationMinutes")], ["10:00", "13:35", "215"]);
  });

  test("a colleague's lessons alone change no proposal; without any in the class the list is plain and says nothing", async () => {
    await setOwn(wmc);
    setColleagues(wmc, [2, 5]);
    const theirs = await newTest(wmc, "Timetable: a colleague's only");
    const proposal = async () => {
      const plain = defaultStart(periods);
      assert.deepEqual([await valueOf("date"), await valueOf("period")], [plain.date, String(plain.n)]);
    };
    await openPage(page, `/exam/tests/${theirs.id}`, `${form} sl-period-input[name=period]`);
    await proposal();

    setColleagues(wmc);
    setColleagues(dbi);
    const none = await newTest(bare, "Timetable: none");
    await openPage(page, `/exam/tests/${none.id}`, `${form} sl-period-input[name=period]`);
    await proposal();
    assert.deepEqual(await note(), { text: "", mark: null });
    assert.ok((await periodRows(page, "period")).every((row) => row.lesson === null && row.others.length === 0));
    assert.deepEqual(await markedDays(), {});
  });

  test("the calendar in the sitting forms: a day off struck through, a cancelled lesson named, and the proposal past a break (school-calendar)", async () => {
    await setOwn(wmc, [1, 2], [1, 3]);
    setColleagues(wmc);
    setColleagues(dbi, [1, 4]);
    const after = (date, days) => {
      let day = date;
      for (let step = 0; step < days; step++) day = nextDate(day);
      return day;
    };
    const nextMonday = after(monday, 7);
    const year = (await fetchAs(teacher, `/exam/api/courses/${wmc.id}`)).json.year;
    const mark = async (body) => {
      const answer = await fetchAs(teacher, `/exam/api/calendar?course=${wmc.id}`, { method: "PUT", body });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
    };
    try {
      await mark({ from: monday, off: true, label: "Excursion" });
      await mark({ from: nextMonday, fromPeriod: 3, toPeriod: 3, off: true, label: "Assembly" });
      const marked = await newTest(wmc, "Calendar: marks");
      await openPage(page, `/exam/tests/${marked.id}`, `${form} sl-period-input[name=period]`);
      await setDate(monday);
      const days = await markedDays();
      assert.deepEqual([days[monday].tone, days[monday].title], ["off", "off: Excursion"], "a day without its lessons");
      assert.ok(days[monday].label.endsWith(", off: Excursion"), days[monday].label);
      assert.equal(
        await page.evaluate((day) => {
          document.querySelector(".sl-exam-sitting-form sl-date-input .sl-date-input-toggle").click();
          const button = document.querySelector(`.sl-exam-sitting-form sl-date-input button[data-day="${day}"]`);
          const look = `${getComputedStyle(button).textDecorationLine}, ${getComputedStyle(button, "::after").content}`;
          document.querySelector(".sl-exam-sitting-form sl-date-input .sl-date-input-toggle").click();
          return look;
        }, monday),
        "line-through, none",
        "its number struck through, no dot"
      );
      await setDate(nextMonday);
      const kept = (await markedDays())[nextMonday];
      assert.deepEqual([kept.tone, kept.title], ["own", "WMC: lesson 2 · lesson 3 is cancelled (Assembly)"], "the day keeps its mark and names the cancelled lesson");
      await choosePeriod(page, "period", 3);
      const row = await page.$eval(`${form} sl-period-input[name=period]`, (field) => {
        field.querySelector(".sl-exam-period-toggle").click();
        const third = field.querySelector('.sl-exam-period-row[data-period="3"]');
        const found = { off: third.querySelector(".sl-exam-period-off")?.textContent ?? null, mark: third.querySelector("[data-mark]")?.dataset.mark ?? null };
        field.querySelector(".sl-exam-period-toggle").click();
        return found;
      });
      assert.deepEqual(row, { off: "off: Assembly", mark: null }, "the row says it is off and carries no lesson mark");
      assert.equal(await page.$eval(`${form} .sl-exam-sitting-lesson`, (span) => span.textContent), "lesson 3 is cancelled (Assembly)");
      await choosePeriod(page, "period", 4);
      assert.equal((await periodRows(page, "period"))[4].others[0], `DBI (${colleague})`, "the other course's lesson stays");

      // A break from today on: the proposal is the first own lesson after it, online and offline.
      await mark({ from: year.startsOn, to: year.endsOn, off: false });
      const today = viennaLocal(new Date()).date;
      const afterBreak = after(monday, 14);
      await mark({ from: today, to: after(monday, 13), off: true, label: "Christmas break" });
      const online = await newTest(wmc, "Calendar: online past a break");
      const course = (await fetchAs(teacher, `/exam/api/tests/${online.id}`)).json.course;
      const proposed = defaultStart(periods, new Date(), course.lessons, course.timeOff);
      // The Monday after it, unless the school has that one off too.
      assert.ok(proposed.date >= afterBreak && weekdayOf(proposed.date) === 1, `the first own lesson after the break, not ${proposed.date}`);
      await openPage(page, `/exam/tests/${online.id}`, `${form} sl-period-input[name=period]`);
      assert.deepEqual([await valueOf("date"), await valueOf("period")], [proposed.date, String(proposed.n)]);
      const offline = await newTest(wmc, "Calendar: offline past a break", 20);
      const planned = defaultPeriods(periods, new Date(), course.lessons, course.timeOff);
      assert.equal(planned.date, proposed.date);
      await openPage(page, `/exam/tests/${offline.id}`, `${form} sl-period-input[name=fromPeriod]`);
      assert.deepEqual([await valueOf("date"), await valueOf("fromPeriod")], [planned.date, String(planned.from)]);
    } finally {
      await mark({ from: year.startsOn, to: year.endsOn, off: false });
    }
  });
});

describe("the school calendar", () => {
  const periodList =
    "0=07:05-07:55,1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30," +
    "8=14:35-15:25,9=15:30-16:20,10=16:25-17:15,11=17:20-18:05,12=18:05-18:50,13=19:00-19:45,14=19:45-20:30,15=20:40-21:25,16=21:25-22:10";
  const periods = parsePeriods(periodList);
  const colleague = "tt-calendar-colleague";
  // A year of its own, far ahead, so nothing here touches the current year's calendar.
  const yearBody = { name: "2032/33", startsOn: "2032-09-06", summerStartsOn: "2033-02-14", endsOn: "2033-07-01" };
  let teacher;
  let admin;
  let page;
  let year;
  let klass;
  let wmc;
  let dbi;

  const day = (date) => `.sl-exam-calendar-day[data-day="${date}"]`;
  /** A day of the year view: whether it is off, its kind, inherited, in part, and its name. */
  const dayState = (target, date) =>
    target.$eval(day(date), (button) => ({
      off: button.classList.contains("is-off"),
      kind: [...button.classList].find((name) => name.startsWith("kind-"))?.slice(5) ?? null,
      above: button.classList.contains("is-above"),
      partial: button.classList.contains("is-partial"),
      title: button.title,
      label: button.getAttribute("aria-label"),
    }));
  /** The entries of the level `query` names, as the API answers them, without ids. */
  const entriesOf = async (session, query, level) =>
    (await fetchAs(session, `/exam/api/calendar?${query}`)).json.entries
      .filter((entry) => entry.level === level)
      .map(({ fromDate, toDate, fromPeriod, toPeriod, kind, code, label }) => [fromDate, toDate, fromPeriod, toPeriod, kind, code, label]);
  const put = async (session, query, body) => {
    const answer = await fetchAs(session, `/exam/api/calendar?${query}`, { method: "PUT", body });
    assert.equal(answer.status, 200, JSON.stringify(answer.json));
  };
  const clear = (session, query) => put(session, query, { from: yearBody.startsOn, to: yearBody.endsOn, off: false });
  const openCalendar = (target, path) => openPage(target, path, ".sl-exam-calendar-view");
  const switchOn = async (target) => {
    if ((await target.$eval(".sl-exam-calendar-switch", (button) => button.getAttribute("aria-pressed"))) !== "true") await click(target, ".sl-exam-calendar-switch");
    assert.equal(await target.$eval(".sl-exam-calendar-switch", (button) => button.getAttribute("aria-pressed")), "true");
  };
  const switchOff = async (target) => {
    if ((await target.$eval(".sl-exam-calendar-switch", (button) => button.getAttribute("aria-pressed"))) === "true") await click(target, ".sl-exam-calendar-switch");
  };
  const message = (target) => target.$eval(".sl-exam-calendar-message", (p) => p.textContent);
  /** Waits until the page draws `date` off (or on), the answer of a change being drawn. */
  const drawnOff = (target, date, off = true) => eventually(async () => (await target.$(day(date))) && (await dayState(target, date)).off, off);
  /** Drags from the centre of `from` to the centre of `to`, as a pointer does. */
  async function drag(target, from, to) {
    const centre = async (selector) => {
      const box = await (await target.waitForSelector(selector, { timeout: 10000 })).boundingBox();
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const [x1, y1] = await centre(from);
    const [x2, y2] = await centre(to);
    await target.mouse.move(x1, y1);
    await target.mouse.down();
    await target.mouse.move(x2, y2, { steps: 5 });
    await target.mouse.up();
  }

  before(async () => {
    teacher = await sharedSession("teacher");
    page = teacher.page;
    await page.emulateTimezone("Europe/Vienna");
    if ((await fetchAs(teacher, "/exam/api/me")).json.periods.length === 0) {
      await restartApplication({ env: { SCHOOL_PERIODS: periodList } });
      await reauthenticate(teacher);
    }
    admin = await sharedSession("admin");
    await reauthenticate(admin);
    const created = await fetchAs(teacher, "/exam/api/years", { method: "POST", body: yearBody });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    year = created.json;
    const filled = await fetchAs(admin, `/exam/api/years/${year.id}/holidays`, { method: "POST", body: { region: "upper-austria" } });
    assert.equal(filled.status, 200, JSON.stringify(filled.json));
    // One student, so a course's gradebook draws its sheet (calendar-events: a column's date picker).
    const made = await createClassFor(teacher, year.id, { name: "8XCA", students: ["tt-calendar-student"] });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    klass = made.json;
    const newCourse = async (subject) => (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject, language: "en" } })).json;
    [wmc, dbi] = [await newCourse("WMC"), await newCourse("DBI")];
    await setOwnLessons(teacher, wmc.id, [{ weekday: 1, period: 2 }, { weekday: 1, period: 3 }]);
    const { db } = openDatabase(run.databasePath);
    try {
      enterLessons(db, dbi.id, colleague, [{ weekday: 1, period: 4 }], periods);
    } finally {
      db.close();
    }
  });

  after(async () => {
    if (!year) return;
    for (const course of [wmc, dbi].filter(Boolean)) await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "DELETE" });
    if (klass) await deleteClassAsAdmin(klass.id);
    await fetchAs(teacher, `/exam/api/years/${year.id}`, { method: "DELETE" });
  });

  test("the year view: the school's filled-in year, a class's own and inherited time off, a day off in part, the empty state, and no switch where nothing may change", async () => {
    await openCalendar(page, `/exam/calendar?year=${year.id}`);
    assert.equal(await page.$$eval(".sl-exam-calendar-month", (months) => months.length), 11, "September to July");
    assert.equal(await page.$(".sl-exam-calendar-switch"), null, "a teacher changes nothing on the school's level");
    const christmas = await dayState(page, "2032-12-27");
    assert.deepEqual([christmas.off, christmas.kind, christmas.above, christmas.title], [true, "vacation", false, "Christmas holidays, the whole school"]);
    assert.ok(christmas.label.startsWith("Monday, ") && christmas.label.endsWith(", Christmas holidays, the whole school"), christmas.label);
    assert.deepEqual((({ off, kind }) => [off, kind])(await dayState(page, "2032-12-08")), [true, "holiday"]);
    assert.deepEqual((({ off, kind }) => [off, kind])(await dayState(page, "2033-03-15")), [false, null]);
    assert.equal(await page.$eval(".sl-exam-calendar-path [aria-current]", (step) => step.textContent), "2032/33");
    assert.deepEqual(await page.$$eval(".sl-exam-calendar-legend li", (items) => items.map((item) => item.textContent)), ["Public holiday", "School holidays", "Free", "Off in part", "Semester boundary", "Matura written", "Matura oral", "Grade deadline", "Other"]);

    await put(teacher, `class=${klass.id}`, { from: "2033-03-07", to: "2033-03-11", off: true, label: "Ski course" });
    await put(teacher, `course=${wmc.id}`, { from: "2033-03-14", fromPeriod: 3, toPeriod: 3, off: true, label: "Assembly" });
    try {
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      assert.deepEqual(await page.$$eval(".sl-exam-calendar-path a, .sl-exam-calendar-path [aria-current]", (steps) => steps.map((step) => step.textContent)), ["2032/33", "8XCA"]);
      const ski = await dayState(page, "2033-03-08");
      assert.deepEqual([ski.off, ski.kind, ski.above, ski.title], [true, "free", false, "Ski course, class 8XCA"]);
      const inherited = await dayState(page, "2032-12-27");
      assert.deepEqual([inherited.off, inherited.above], [true, true], "the school's break, drawn quieter");
      const part = await dayState(page, "2033-03-14");
      assert.deepEqual([part.off, part.partial, part.title], [false, true, "Assembly, course WMC, period 3"]);
      assert.ok(await page.$(".sl-exam-calendar-switch"), "a teacher of the class may mark its time off");
      const listed = await page.$$eval(".sl-exam-calendar-entries tbody tr", (rows) => rows.map((row) => [row.cells[0].textContent, row.querySelector("input").value]));
      assert.equal(listed.length, 1, "the class's own entries");
      assert.match(listed[0][0], /^07\D03\D2033 – 11\D03\D2033$/);
      assert.equal(listed[0][1], "Ski course", "named");

      // A closed year: shown, and nothing to mark.
      const closed = await page.evaluateOnNewDocument(() => {
        const original = window.fetch;
        window.fetch = async (url, options) => {
          const response = await original(url, options);
          // The client's own reads only: the check's requests go to the whole address.
          if (!String(url).startsWith("/exam/api/calendar")) return response;
          const view = await response.json();
          view.year.closed = true;
          view.canWrite = false;
          return new Response(JSON.stringify(view), { status: 200 });
        };
      });
      try {
        await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
        assert.equal(await page.$(".sl-exam-calendar-switch"), null, "no switch in a closed year");
        assert.ok(await page.$(".sl-exam-closed-note"));
        assert.equal(await page.$eval(".sl-exam-calendar-entries input", (field) => field.disabled), true);
      } finally {
        await page.removeScriptToEvaluateOnNewDocument(closed.identifier);
      }
    } finally {
      await clear(teacher, `class=${klass.id}`);
      await clear(teacher, `course=${wmc.id}`);
    }

    // A year without filled-in holidays, as every year before the calendar: a teacher reads that an admin fills them in.
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("DELETE FROM time_off WHERE school_year_id = ? AND class_id IS NULL AND course_id IS NULL").run(year.id);
    } finally {
      db.close();
    }
    await openCalendar(page, `/exam/calendar?year=${year.id}`);
    assert.match(await page.$eval(".sl-exam-calendar-empty", (box) => box.textContent), /no holidays .* yet\.An admin can fill in/);
    assert.equal(await page.$(".sl-exam-calendar-fill"), null);
    await openCalendar(admin.page, `/exam/calendar?year=${year.id}`);
    assert.equal(await admin.page.$eval(".sl-exam-calendar-region-select", (select) => select.value), "upper-austria", "the year's federal state is chosen");
    await click(admin.page, ".sl-exam-calendar-fill");
    await eventually(() => message(admin.page), "Holidays filled in.");
    assert.equal(await admin.page.$(".sl-exam-calendar-empty"), null);
    assert.deepEqual((({ off, kind }) => [off, kind])(await dayState(admin.page, "2032-12-27")), [true, "vacation"]);
  });

  test("marking: a day and its name, a week twice, a week partly off with Undo, a drag, an inherited day, the switch off, the keyboard, all kept over a reload", async () => {
    const query = `class=${klass.id}`;
    const own = () => entriesOf(teacher, query, "class");
    try {
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      await switchOn(page);

      await click(page, day("2033-03-15"));
      await page.waitForSelector(".sl-exam-calendar-name", { timeout: 10000 });
      assert.equal(await page.evaluate(() => document.activeElement.classList.contains("sl-exam-calendar-name")), true, "the name's field takes the focus");
      assert.equal(await page.$eval(".sl-exam-undo-notice .sl-exam-undo-text", (text) => text.textContent), "Marked as time off.");
      await page.keyboard.type("Sports day");
      await page.keyboard.press("Enter");
      await eventually(own, [["2033-03-15", "2033-03-15", null, null, "free", null, "Sports day"]]);
      await eventually(async () => (await page.$(day("2033-03-15"))) && (await dayState(page, "2033-03-15")).title, "Sports day, class 8XCA");

      await click(page, '.sl-exam-calendar-week[data-week="2033-03-21"]');
      await drawnOff(page, "2033-03-23");
      await eventually(own, [
        ["2033-03-15", "2033-03-15", null, null, "free", null, "Sports day"],
        ["2033-03-21", "2033-03-25", null, null, "free", null, null],
      ]);
      await click(page, '.sl-exam-calendar-week[data-week="2033-03-21"]');
      await drawnOff(page, "2033-03-23", false);
      assert.deepEqual(await own(), [["2033-03-15", "2033-03-15", null, null, "free", null, "Sports day"]], "the same week again clears it");

      // The week of Easter Monday: not all off, so it is marked; Undo takes it back.
      await click(page, '.sl-exam-calendar-week[data-week="2033-04-18"]');
      await drawnOff(page, "2033-04-20");
      assert.equal((await own()).length, 2);
      await click(page, ".sl-exam-undo-notice:last-child .sl-exam-undo");
      await drawnOff(page, "2033-04-20", false);
      assert.deepEqual(await own(), [["2033-03-15", "2033-03-15", null, null, "free", null, "Sports day"]], "Undo takes the week back");

      await drag(page, day("2033-05-09"), day("2033-05-11"));
      await drawnOff(page, "2033-05-10");
      assert.deepEqual((await own()).find((entry) => entry[0] === "2033-05-09") ?? null, ["2033-05-09", "2033-05-11", null, null, "free", null, null]);

      await click(page, day("2032-12-27"));
      assert.equal(await eventually(() => message(page), "This is off for the whole school; it can only be changed there."), "This is off for the whole school; it can only be changed there.");

      // By keyboard: Shift with the arrows spans a range, Enter marks it.
      await page.focus(day("2033-06-13"));
      await page.keyboard.down("Shift");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.up("Shift");
      assert.equal(await page.evaluate(() => document.activeElement.dataset.day), "2033-06-15");
      await page.keyboard.press("Enter");
      await drawnOff(page, "2033-06-14");
      assert.deepEqual((await own()).find((entry) => entry[0] === "2033-06-13") ?? null, ["2033-06-13", "2033-06-15", null, null, "free", null, null]);
      await page.keyboard.press("Escape");

      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      assert.equal(await page.$eval(".sl-exam-calendar-switch", (button) => button.getAttribute("aria-pressed")), "true", "the switch is remembered");
      for (const date of ["2033-03-15", "2033-05-10", "2033-06-14"]) assert.equal((await dayState(page, date)).off, true, `${date} after the reload`);
      assert.equal((await dayState(page, "2033-03-22")).off, false);

      await switchOff(page);
      await click(page, day("2033-03-16"));
      await page.waitForSelector(".sl-exam-calendar-week-view", { timeout: 10000 });
      assert.match(await page.$eval(".sl-exam-calendar-week-title", (title) => title.textContent), /^Week 11, 14\D03\D2033 – 18\D03\D2033$/, "with the switch off a day opens its week");
    } finally {
      await clear(teacher, query);
    }
  });

  test("the kind of a mark on the school's level, with Undo, free on every opening, none below the school, and changed in the list (calendar-refill-and-kinds)", async () => {
    const schoolQuery = `year=${year.id}`;
    const school = () => entriesOf(admin, schoolQuery, "school");
    const at = async (date) => (await school()).find((entry) => entry[0] === date) ?? null;
    const target = admin.page;
    try {
      await openCalendar(target, `/exam/calendar?${schoolQuery}`);
      await switchOn(target);
      const pressed = () => target.$eval(".sl-exam-calendar-kinds [aria-pressed=true]", (button) => button.dataset.kind);
      assert.equal(await pressed(), "free", "the kind starts as free");
      assert.deepEqual(await target.$$eval(".sl-exam-calendar-kind", (buttons) => buttons.map((button) => button.textContent)), ["Free", "School holidays", "Public holiday"]);

      // Marking with a kind: the mark carries it, and Undo takes it back.
      await click(target, '.sl-exam-calendar-kind[data-kind="vacation"]');
      assert.equal(await pressed(), "vacation");
      await click(target, day("2033-05-06"));
      await drawnOff(target, "2033-05-06");
      assert.equal((await dayState(target, "2033-05-06")).kind, "vacation", "drawn as school holidays");
      assert.deepEqual(await at("2033-05-06"), ["2033-05-06", "2033-05-06", null, null, "vacation", null, null]);
      await target.keyboard.press("Escape");
      await click(target, ".sl-exam-undo-notice:last-child .sl-exam-undo");
      await drawnOff(target, "2033-05-06", false);
      assert.equal(await at("2033-05-06"), null, "Undo clears it again");
      // Once more, named in the field that appears.
      await click(target, day("2033-05-06"));
      await target.waitForSelector(".sl-exam-calendar-name", { timeout: 10000 });
      await target.keyboard.type("Schulautonomer Tag");
      await target.keyboard.press("Enter");
      await eventually(() => at("2033-05-06"), ["2033-05-06", "2033-05-06", null, null, "vacation", null, "Schulautonomer Tag"]);

      // The kind starts as free on every opening, not remembered.
      await openCalendar(target, `/exam/calendar?${schoolQuery}`);
      assert.equal(await pressed(), "free");
      await click(target, day("2033-05-09"));
      await drawnOff(target, "2033-05-09");
      assert.deepEqual(await at("2033-05-09"), ["2033-05-09", "2033-05-09", null, null, "free", null, null]);
      await target.keyboard.press("Escape");

      // Changing the kind in the list: saved as it changes, and drawn anew.
      const row = await target.$$eval(".sl-exam-calendar-entries tbody tr", (rows) => rows.findIndex((one) => one.querySelector("input")?.value === "" && /09\D05\D2033/.test(one.cells[0].textContent)));
      assert.ok(row >= 0, "the entry of 2033-05-09 is listed");
      const field = `.sl-exam-calendar-entries tbody tr:nth-child(${row + 1}) select.sl-exam-calendar-entry-kind`;
      assert.equal(await target.$eval(field, (one) => one.value), "free");
      await target.select(field, "vacation");
      await target.waitForFunction((s) => document.querySelector(s)?.classList.contains("is-saved"), { timeout: 10000 }, field);
      assert.deepEqual(await at("2033-05-09"), ["2033-05-09", "2033-05-09", null, null, "vacation", null, null]);
      await eventually(async () => (await dayState(target, "2033-05-09")).kind, "vacation");
      assert.equal(await target.$$eval(".sl-exam-calendar-entries tbody tr", (rows) => rows.every((one) => one.querySelector("select.sl-exam-calendar-entry-kind"))), true, "a kind field per entry for an admin");

      // A teacher who is no admin reads the kind as text on the school's calendar.
      await openCalendar(page, `/exam/calendar?${schoolQuery}`);
      assert.equal(await page.$(".sl-exam-calendar-entry-kind"), null);
      assert.ok((await page.$$eval(".sl-exam-calendar-entries tbody tr", (rows) => rows.map((one) => one.cells[2].textContent))).includes("Public holiday"));

      // No kind of time off below the school: the class's page offers free and the four kinds of event (calendar-events), and a mark is free with the name's field.
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      await switchOn(page);
      assert.deepEqual(await page.$$eval(".sl-exam-calendar-kinds [data-kind]", (buttons) => buttons.map((button) => button.dataset.kind)), ["free", "matura-written", "matura-oral", "grade-deadline", "other"]);
      await click(page, day("2033-05-10"));
      await page.waitForSelector(".sl-exam-calendar-name", { timeout: 10000 });
      await page.keyboard.press("Escape");
      assert.deepEqual(await entriesOf(teacher, `class=${klass.id}`, "class"), [["2033-05-10", "2033-05-10", null, null, "free", null, null]]);
    } finally {
      await put(admin, schoolQuery, { from: "2033-05-06", to: "2033-05-09", off: false });
      await clear(teacher, `class=${klass.id}`);
    }
  });

  test("the semester boundaries: marked in the year view, also on a day off, and named in the week view's head (calendar-refill-and-kinds)", async () => {
    const edges = (target) =>
      target.$$eval(".sl-exam-calendar-day.is-semester-edge", (days) => days.map((one) => [one.dataset.day, one.dataset.semester]));
    try {
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      await switchOff(page);
      assert.deepEqual(await edges(page), [["2032-09-06", "start"], ["2033-02-14", "summer"], ["2033-07-01", "end"]]);
      const summer = await dayState(page, "2033-02-14");
      assert.equal(summer.off, false);
      assert.match(summer.title, /^Start of the summer semester$/);
      assert.match(summer.label, /, Start of the summer semester$/);
      assert.ok((await page.$$eval(".sl-exam-calendar-legend li", (items) => items.map((item) => item.textContent))).includes("Semester boundary"));
      // The mark does not rely on colour alone: a bar of its own on the day's edge.
      assert.equal(await page.$eval(day("2033-02-14"), (one) => getComputedStyle(one, "::before").content), '""');

      // A boundary on a day off: both drawn, both named.
      await put(admin, `year=${year.id}`, { from: "2033-02-14", off: true, kind: "vacation", label: "Ski day" });
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      const both = await dayState(page, "2033-02-14");
      assert.deepEqual([both.off, both.kind, both.above], [true, "vacation", true]);
      assert.equal(both.title, "Start of the summer semester\nSki day, the whole school");
      assert.ok(await page.$eval(day("2033-02-14"), (one) => one.classList.contains("is-semester-edge")));

      // The week view names it in the head of Monday.
      await click(page, day("2033-02-15"));
      await page.waitForSelector(".sl-exam-calendar-week-grid", { timeout: 10000 });
      const heads = await page.$$eval(".sl-exam-calendar-week-grid thead th", (cells) => cells.map((cell) => cell.textContent));
      assert.match(heads[1], /Start of the summer semester/);
      assert.ok(heads.slice(2).every((text) => !/semester/.test(text)), heads.join(" | "));
    } finally {
      await put(admin, `year=${year.id}`, { from: "2033-02-14", off: false });
    }
  });

  test("events (calendar-events): Matura written by a week's number with Undo and a name, its mark and tooltip, the list, a grade deadline by dragging refused, and the school's deadline in a column's date picker with the hint", async () => {
    const query = `class=${klass.id}`;
    const eventsOf = async (session, levelQuery, level) =>
      (await fetchAs(session, `/exam/api/calendar?${levelQuery}`)).json.events.filter((event) => event.level === level).map(({ fromDate, toDate, kind, label }) => [fromDate, toDate, kind, label]);
    const putEvent = async (session, levelQuery, body) => {
      const answer = await fetchAs(session, `/exam/api/calendar/events?${levelQuery}`, { method: "PUT", body });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
    };
    let column = null;
    try {
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      await switchOn(page);
      await click(page, '.sl-exam-calendar-event-kind[data-kind="matura-written"]');
      assert.equal(await page.$eval('.sl-exam-calendar-event-kind[data-kind="matura-written"]', (button) => button.getAttribute("aria-pressed")), "true");
      await click(page, '.sl-exam-calendar-week[data-week="2033-05-02"]');
      await eventually(() => eventsOf(teacher, query, "class"), [["2033-05-02", "2033-05-06", "matura-written", null]]);
      await eventually(async () => Boolean(await page.$(`${day("2033-05-03")} .sl-exam-event-mark[data-event-kind="matura-written"]`)), true);
      const marked = await dayState(page, "2033-05-03");
      assert.deepEqual([marked.off, marked.title], [false, "Matura written (class 8XCA)"], "an event is no time off, and its tooltip names kind and level");
      assert.match(marked.label, /, Matura written \(class 8XCA\)$/);
      assert.equal(await page.$eval(".sl-exam-undo-notice:last-child .sl-exam-undo-text", (text) => text.textContent), "Event marked.");
      await page.keyboard.press("Escape");
      await click(page, ".sl-exam-undo-notice:last-child .sl-exam-undo");
      await eventually(() => eventsOf(teacher, query, "class"), []);

      // Once more, named in the field that appears; listed below the time off.
      await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
      await click(page, '.sl-exam-calendar-event-kind[data-kind="matura-written"]');
      await click(page, '.sl-exam-calendar-week[data-week="2033-05-02"]');
      await page.waitForSelector(".sl-exam-calendar-name", { timeout: 10000 });
      await page.keyboard.type("Schriftliche Reife");
      await page.keyboard.press("Enter");
      await eventually(() => eventsOf(teacher, query, "class"), [["2033-05-02", "2033-05-06", "matura-written", "Schriftliche Reife"]]);
      await eventually(() => page.$$eval(".sl-exam-calendar-events tbody tr", (rows) => rows.map((row) => [row.dataset.eventKind, row.querySelector("input").value])), [["matura-written", "Schriftliche Reife"]]);

      // A grade deadline is a single day: a drag over two changes nothing.
      await click(page, '.sl-exam-calendar-event-kind[data-kind="grade-deadline"]');
      await drag(page, day("2033-06-22"), day("2033-06-23"));
      await eventually(() => message(page), "A grade deadline is a single day: click one day.");
      assert.equal((await eventsOf(teacher, query, "class")).length, 1);

      // The school's grade deadline, an admin's, in a column's date picker, and the hint at a column after it.
      await putEvent(admin, `year=${year.id}`, { from: "2033-06-17", kind: "grade-deadline", on: true });
      const created = await fetchAs(teacher, `/exam/api/courses/${wmc.id}/assessments`, { method: "POST", body: { kind: "test", name: "Late test", date: "2033-06-21", maxPoints: 10 } });
      assert.equal(created.status, 200, JSON.stringify(created.json));
      column = created.json;
      await openPage(page, `/exam/courses/${wmc.id}/gradebook?semester=ss`, ".sl-exam-sheet");
      const head = `th[data-column="${column.id}"]`;
      assert.match(await page.$eval(`${head} .sl-exam-column-deadline`, (mark) => mark.getAttribute("aria-label")), /^After the grade deadline of 17\D06\D2033$/);
      await click(page, `${head} button.sl-exam-column-edit`);
      await page.waitForSelector("dialog[open] sl-date-input[name=date]", { timeout: 10000 });
      assert.match(await page.$eval("dialog[open] .sl-exam-deadline-hint", (hint) => hint.textContent), /^After the grade deadline of 17\D06\D2033$/);
      await click(page, "dialog[open] sl-date-input[name=date] .sl-date-input-toggle");
      const deadlineDay = 'dialog[open] .sl-date-input-grid button[data-day="2033-06-17"]';
      await page.waitForSelector(deadlineDay, { timeout: 10000 });
      assert.deepEqual(await page.$eval(deadlineDay, (button) => [button.dataset.events, button.title, Boolean(button.querySelector(".sl-exam-event-mark"))]), ["grade-deadline", "Grade deadline", true]);
      // Choosing a day before it takes the hint away; nothing is refused.
      await click(page, 'dialog[open] .sl-date-input-grid button[data-day="2033-06-16"]');
      await eventually(() => page.$eval("dialog[open] .sl-exam-deadline-hint", (hint) => hint.textContent), "");
      await page.keyboard.press("Escape");
    } finally {
      if (column) await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
      await putEvent(admin, `year=${year.id}`, { from: "2033-06-17", kind: "grade-deadline", on: false });
      await putEvent(teacher, query, { from: yearBody.startsOn, to: yearBody.endsOn, kind: "matura-written", on: false });
    }
  });

  test("the week view: the class's lessons, a cancelled lesson of a course, the school from period 5 on, a weekday's head, a course's empty cell, and none without periods", async () => {
    const cell = (date, n) => `.sl-exam-calendar-cell[data-cell="${date}:${n}"]`;
    const openWeek = async (target, path, date) => {
      await openCalendar(target, path);
      await switchOff(target);
      await click(target, day(date));
      await target.waitForSelector(".sl-exam-calendar-week-grid", { timeout: 10000 });
    };
    try {
      await openWeek(page, `/exam/classes/${klass.id}/calendar`, "2033-03-14");
      assert.equal(await page.$$eval(".sl-exam-calendar-week-grid tbody tr", (rows) => rows.length), 17);
      assert.deepEqual(
        await page.$$eval(`${cell("2033-03-14", 2)}, ${cell("2033-03-14", 4)}`, (cells) => cells.map((one) => one.querySelector(".sl-exam-calendar-lesson").firstChild.textContent)),
        ["WMC", "DBI"]
      );

      // On the course's page, a lesson cell cancels that lesson; a cell without one is not marked.
      await openWeek(page, `/exam/courses/${wmc.id}/calendar`, "2033-03-14");
      await switchOn(page);
      assert.equal(await page.$eval(cell("2033-03-15", 2), (one) => one.getAttribute("aria-disabled")), "true", "no lesson of the course then");
      await click(page, cell("2033-03-15", 2));
      await click(page, cell("2033-03-14", 3));
      await eventually(() => entriesOf(teacher, `course=${wmc.id}`, "course"), [["2033-03-14", "2033-03-14", 3, 3, "free", null, null]]);
      await eventually(async () => (await page.$(cell("2033-03-14", 3))) && page.$eval(cell("2033-03-14", 3), (one) => one.querySelector(".sl-exam-calendar-lesson").classList.contains("is-cancelled")), true);
      await page.keyboard.press("Escape");
      await openWeek(page, `/exam/classes/${klass.id}/calendar`, "2033-03-14");
      const shown = await page.$eval(cell("2033-03-14", 3), (one) => [one.querySelector(".sl-exam-calendar-lesson").classList.contains("is-cancelled"), one.outerHTML]);
      assert.equal(shown[0], true, `the class's week shows it: ${shown[1]}`);
      assert.equal(await page.$eval(cell("2033-03-14", 2), (one) => one.querySelector(".sl-exam-calendar-lesson").classList.contains("is-cancelled")), false);

      // A weekday's head marks the whole day for the class.
      await switchOn(page);
      await click(page, '.sl-exam-calendar-day-head[data-head="2033-03-18"]');
      await eventually(() => entriesOf(teacher, `class=${klass.id}`, "class"), [["2033-03-18", "2033-03-18", null, null, "free", null, null]]);

      // The school from period 5 on: a drag down the column, by an admin.
      await openWeek(admin.page, `/exam/calendar?year=${year.id}`, "2033-03-17");
      await switchOn(admin.page);
      await drag(admin.page, cell("2033-03-17", 5), cell("2033-03-17", 16));
      await eventually(async () => (await entriesOf(admin, `year=${year.id}`, "school")).find((entry) => entry[0] === "2033-03-17") ?? null, ["2033-03-17", "2033-03-17", 5, null, "free", null, null]);
      await put(admin, `year=${year.id}`, { from: "2033-03-17", off: false });

      // Without periods there is no week: a day opens nothing.
      const without = await page.evaluateOnNewDocument(() => {
        const original = window.fetch;
        window.fetch = async (url, options) => {
          const response = await original(url, options);
          if (String(url) !== "/exam/api/me") return response;
          const me = await response.json();
          me.periods = [];
          return new Response(JSON.stringify(me), { status: 200 });
        };
      });
      try {
        await openCalendar(page, `/exam/classes/${klass.id}/calendar`);
        await switchOff(page);
        await click(page, day("2033-03-16"));
        assert.equal(await page.$(".sl-exam-calendar-week-view"), null);
        assert.ok(await page.$(".sl-exam-calendar-months"));
      } finally {
        await page.removeScriptToEvaluateOnNewDocument(without.identifier);
      }
    } finally {
      await clear(teacher, `class=${klass.id}`);
      await clear(teacher, `course=${wmc.id}`);
    }
  });
});

// Last: an admin's corrections of what students have written (`online-test`).
describe("online tests: an admin's corrections", () => {
  let student;
  let teacher;
  let admin;
  let course;
  let questions;

  /** A test of the GB course that the shared student has written and submitted, in a sitting still open. */
  async function writtenTest(name) {
    const test = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.slice(0, 3).map((q) => q.id) } })).json;
    const sitting = (
      await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    const submitted = await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" });
    assert.equal(submitted.status, 200, JSON.stringify(submitted.json));
    return { test, sitting, attempt: writing.attempt };
  }

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await reauthenticate(session).catch(() => {});
    ({ course, questions } = await examFixture(teacher));
    // The tests here have three questions: the shared two and one of this group's own.
    const category = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: null, nameDe: "Korrekturen", nameEn: "Corrections" } });
    assert.equal(category.status, 200, JSON.stringify(category.json));
    const third = await fetchAs(teacher, "/exam/api/pool/questions", {
      method: "POST",
      body: {
        categoryId: category.json.id,
        type: "multichoice",
        nameDe: "Korrektur-Frage",
        nameEn: "Correction question",
        textDe: "<p>Was ist richtig?</p>",
        textEn: "<p>What is right?</p>",
        answers: [
          { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
          { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
        ],
      },
    });
    assert.equal(third.status, 200, JSON.stringify(third.json));
    questions = [...questions, third.json.question];
  });

  test("/me tells an admin from a teacher", async () => {
    assert.equal((await fetchAs(admin, "/exam/api/me")).json.admin, true);
    assert.equal((await fetchAs(teacher, "/exam/api/me")).json.admin, false);
  });

  test("a teacher who is no admin can take back nothing written, and is offered nothing", async () => {
    const { test, attempt } = await writtenTest("Admin: refused");
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" })).status, 409);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}/questions/${questions[0].id}`, { method: "DELETE" })).status, 403);
    assert.equal((await fetchAs(teacher, `/exam/api/attempts/${attempt}`, { method: "DELETE" })).status, 403);
    assert.equal((await fetchAs(student, `/exam/api/attempts/${attempt}`, { method: "DELETE" })).status, 403);
    await openPage(teacher.page, `/exam/tests/${test.id}`, ".sl-exam-test-questions li");
    const offered = await teacher.page.evaluate(() => ({
      admin: document.querySelectorAll(".sl-exam-admin").length,
      remove: document.querySelectorAll(".sl-exam-test-remove").length,
    }));
    assert.deepEqual(offered, { admin: 0, remove: 0 });
    assert.equal(await testMenuOffers(teacher.page, "delete"), false, "no Delete test for a teacher");
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.questions.length, 3, "nothing changed");
  });

  test("an admin removes a question from a written test in the page, and the attempt is scored over the rest", async () => {
    const { test, attempt } = await writtenTest("Admin: remove");
    const page = admin.page;
    await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test-questions .sl-exam-test-remove.sl-exam-admin");
    const first = await page.$eval(".sl-exam-test-questions > li", (li) => li.dataset.question);
    const button = `.sl-exam-test-questions > li[data-question="${first}"] .sl-exam-test-remove`;
    await confirmInDialog(page, button, {
      between: (said) => assert.deepEqual(said.losses, ["1 submitted attempt is scored again without it"]),
    });
    await page.waitForFunction(() => document.querySelectorAll(".sl-exam-test-questions > li").length === 2, { timeout: 10000 });
    assert.equal((await fetchAs(admin, `/exam/api/tests/${test.id}`)).json.questions.length, 2);
    const { db } = openDatabase(run.databasePath);
    try {
      const row = db.prepare("SELECT score, question_count FROM attempt WHERE id = ?").get(attempt);
      assert.equal(row.question_count, 2);
      assert.ok(row.score >= 0 && row.score <= 2);
    } finally {
      db.close();
    }
  });

  test("an admin deletes an attempt in the live view, and the student counts as not started", async () => {
    const { sitting } = await writtenTest("Admin: attempt");
    const page = admin.page;
    const username = student.username.toLowerCase();
    await openPage(page, `/exam/sittings/${sitting.id}/live`, "#markdown-content");
    await page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
    await confirmInDialog(page, await liveMenuItem(page, username, "delete"));
    await page.waitForFunction((u) => document.querySelector(`sl-exam-live tr[data-username="${u}"]`)?.dataset.status === "not started", { timeout: 10000 }, username);
    const snapshot = (await fetchAs(admin, `/exam/api/sittings/${sitting.id}/live`)).json;
    assert.equal(snapshot.participants.find((p) => p.username === username).attemptId, null);
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, `sl-exam-live tr[data-username="${username}"]`);
    assert.equal(await liveMenuOffers(teacher.page, username, "delete"), false, "no teacher is offered it");
  });

  test("an admin deletes a written test with its attempts", async () => {
    const { test, attempt } = await writtenTest("Admin: delete");
    const page = admin.page;
    await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test");
    const remove = await testMenuItem(page, "delete");
    assert.ok(await page.$(`${remove}.sl-exam-admin`), "marked as an admin's");
    await Promise.all([
      page.waitForNavigation({ timeout: 20000 }),
      confirmInDialog(page, remove, { between: (said) => assert.ok(said.losses.includes("1 attempt with its answers"), JSON.stringify(said)) }),
    ]);
    assert.equal((await fetchAs(admin, `/exam/api/tests/${test.id}`)).status, 404);
    const { db } = openDatabase(run.databasePath);
    try {
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE id = ?").get(attempt).n, 0);
    } finally {
      db.close();
    }
  });

  /** The result of the shared student in the test's gradebook column, in either semester, or undefined. */
  async function gradebookResult(testId) {
    const username = student.username.toLowerCase();
    for (const semester of ["ws", "ss"]) {
      const sheet = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${semester}`)).json;
      const result = sheet.students.find((row) => row.username === username)?.results[`test-${testId}`];
      if (result !== undefined) return result;
    }
    return undefined;
  }

  test("rescheduling a sitting with attempts is an admin's, and its live view hears the window and the deleted attempt", async () => {
    const { sitting } = await writtenTest("Admin: reschedule over the API");
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" })).status, 200);
    const body = { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), attempts: 1 };
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/reschedule`, { method: "POST", body })).status, 403);
    assert.equal((await fetchAs(admin, `/exam/api/sittings/${sitting.id}/reschedule`, { method: "POST", body: { ...body, attempts: 2 } })).status, 409);
    // The admin's page listens to the sitting's stream as the live view does.
    await openPage(admin.page, `/exam/tests`, "#markdown-content");
    await admin.page.evaluate((address) => {
      window.heard = [];
      window.opened = new Promise((resolve) => {
        const source = new EventSource(address);
        source.addEventListener("snapshot", resolve);
        source.addEventListener("change", (event) => window.heard.push(JSON.parse(event.data).type));
      });
    }, `/exam/api/sittings/${sitting.id}/events`);
    await admin.page.evaluate(() => window.opened);
    const moved = await fetchAs(admin, `/exam/api/sittings/${sitting.id}/reschedule`, { method: "POST", body });
    assert.equal(moved.status, 200, JSON.stringify(moved.json));
    assert.deepEqual([moved.json.state, moved.json.attempts], ["scheduled", 0]);
    await admin.page.waitForFunction(() => window.heard.includes("window") && window.heard.includes("deleted"), { timeout: 10000 });
  });

  test("a teacher reschedules a sitting nobody wrote in the page, and it is scheduled on the next weekday", async () => {
    const test = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Reschedule: unwritten", questionIds: questions.slice(0, 2).map((q) => q.id) } })).json;
    const sitting = (
      await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
    const page = teacher.page;
    const line = `${sittingRow(sitting.id)}`;
    await openPage(page, `/exam/tests/${test.id}`, `${line}[data-state="over"] .sl-exam-sitting-reschedule`);
    await click(page, `${line} .sl-exam-sitting-reschedule`);
    await page.waitForSelector(".sl-exam-reschedule .sl-exam-reschedule-kept", { timeout: 5000 });
    assert.equal(await page.$eval(".sl-exam-reschedule-kept dd", (dd) => dd.textContent), "15", "the minutes per attempt are shown, not edited");
    // At the legibility viewport, loaded there as a phone would, nothing in
    // the form runs out of its box. The page itself is wider at 390 px
    // already, by the top bar and the test's own buttons.
    const before = page.viewport();
    await page.setViewport({ width: 390, height: 844 });
    try {
      await openPage(page, `/exam/tests/${test.id}`, `${line} .sl-exam-sitting-reschedule`);
      await click(page, `${line} .sl-exam-sitting-reschedule`);
      await page.waitForSelector(".sl-exam-reschedule", { timeout: 5000 });
      const overflow = await page.evaluate(() =>
        [...document.querySelectorAll(".sl-exam-reschedule *")].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className)
      );
      assert.deepEqual(overflow, [], "the form fits the legibility viewport");
    } finally {
      await page.setViewport(before ?? { width: 1280, height: 800 });
    }
    await openPage(page, `/exam/tests/${test.id}`, `${line} .sl-exam-sitting-reschedule`);
    await click(page, `${line} .sl-exam-sitting-reschedule`);
    await page.waitForSelector(".sl-exam-reschedule-save", { timeout: 5000 });
    await click(page, ".sl-exam-reschedule-save");
    await page.waitForSelector(`${line}[data-state="scheduled"]`, { timeout: 10000 });
    const moved = (await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.sittings[0];
    const day = new Date(moved.opensAt).getUTCDay();
    assert.ok(day >= 1 && day <= 5, "a weekday");
    assert.ok(Date.parse(moved.opensAt) > Date.now(), "in the future");
    assert.deepEqual([moved.durationS, moved.participants], [sitting.durationS, sitting.participants]);
  });

  test("an admin reschedules a written sitting after the dialog and the gradebook loses the result; a teacher is offered nothing", async () => {
    const { test, sitting } = await writtenTest("Admin: reschedule in the page");
    await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" });
    assert.notEqual(await gradebookResult(test.id), undefined, "the result is in the gradebook");
    const line = `${sittingRow(sitting.id)}`;
    await openPage(teacher.page, `/exam/tests/${test.id}`, `${line}[data-state="over"]`);
    assert.equal(await teacher.page.$$eval(".sl-exam-sitting-reschedule", (buttons) => buttons.length), 0, "no Reschedule for a teacher");
    const page = admin.page;
    await openPage(page, `/exam/tests/${test.id}`, `${line} .sl-exam-sitting-reschedule.sl-exam-admin`);
    await click(page, `${line} .sl-exam-sitting-reschedule`);
    await page.waitForSelector(".sl-exam-reschedule-save", { timeout: 5000 });
    await confirmInDialog(page, ".sl-exam-reschedule-save", {
      between: async (said) => {
        assert.deepEqual([said.losses, said.confirm], [["1 attempt with its answers"], "Delete 1 attempt"]);
        assert.equal((await fetchAs(admin, `/exam/api/tests/${test.id}`)).json.sittings[0].attempts, 1, "opening the dialog changes nothing");
      },
    });
    await page.waitForSelector(`${line}[data-state="scheduled"]`, { timeout: 10000 });
    assert.equal(await gradebookResult(test.id), undefined, "the result is gone");
  });

});

// Correcting a written test's question for the make-up (written-test-question-correction):
// the pool correction taken over in the page, the first sitting graded again,
// the make-up writing the corrected version.
describe("online tests: correcting a question for the make-up", () => {
  let student;
  let teacher;

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    for (const session of [student, teacher]) await reauthenticate(session).catch(() => {});
    await examFixture(teacher);
  });

  test("a teacher takes over a correction by the corrected solution at 7:10; the review, the board solution and the gradebook follow, and the make-up writes the new version", async () => {
    const studentName = student.username.toLowerCase();
    const year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    // A class of its own: the shared student and two more who write beside the instance.
    const { db } = openDatabase(run.databasePath);
    let course;
    try {
      const klass = createClass(db, year.id, { name: `9wtc${Date.now() % 100000}`, students: [{ username: studentName }, { username: "wtc-ben" }, { username: "wtc-cara" }] });
      enterTeacher(db, klass.id, teacher.username.toLowerCase());
      course = createCourse(db, klass.id, { subject: "WTC", language: "en" });
    } finally {
      db.close();
    }
    const category = await fetchAs(teacher, "/exam/api/pool/categories", { method: "POST", body: { parentId: null, nameDe: "Nachtermin", nameEn: "Make-up" } });
    assert.equal(category.status, 200, JSON.stringify(category.json));
    const made = await fetchAs(teacher, "/exam/api/pool/questions", {
      method: "POST",
      body: {
        categoryId: category.json.id,
        type: "multichoiceset",
        nameDe: "Cache-Control",
        nameEn: "Cache-Control",
        textDe: "<p>Was speichert ein Cache?</p>",
        textEn: "<p>What may a cache store?</p>",
        answers: [
          { textDe: "<p>A</p>", textEn: "<p>A</p>", correct: true },
          { textDe: "<p>B</p>", textEn: "<p>B</p>", correct: true },
          { textDe: "<p>C</p>", textEn: "<p>C</p>", correct: false },
        ],
      },
    });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    const poolId = made.json.question.id;
    const other = (await fetchAs(teacher, "/exam/api/pool/questions", { method: "POST", body: { ...made.json.question, categoryId: category.json.id, nameDe: "Zweite", nameEn: "Second", textDe: "<p>Zweite</p>", textEn: "<p>Second</p>", answers: [{ textDe: "<p>ja</p>", textEn: "<p>yes</p>", correct: true }, { textDe: "<p>nein</p>", textEn: "<p>no</p>", correct: false }], type: "multichoice" } })).json.question;
    const test = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Make-up correction", questionIds: [poolId, other.id] } })).json;
    const row = test.questions.find((q) => q.questionId === poolId);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${test.id}/questions/${row.id}`, { method: "PUT", body: { weight: 10 } })).status, 200);
    const first = (
      await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15, participants: [studentName, "wtc-ben"] },
      })
    ).json;
    assert.ok(first.id, JSON.stringify(first));

    // The shared student chooses A and C, wrong by the first solution; Ben chooses A and B, right by it.
    const writing = (await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).json;
    const cache = writing.questions.find((q) => q.text.includes("cache"));
    const tokens = cache.answers.filter((a) => ["<p>A</p>", "<p>C</p>"].includes(a.text.trim())).map((a) => a.token);
    assert.equal((await fetchAs(student, `/exam/api/attempts/${writing.attempt}/questions/${cache.n}`, { method: "PUT", body: { tokens } })).status, 200);
    assert.equal((await fetchAs(student, `/exam/api/attempts/${writing.attempt}/submit`, { method: "POST" })).status, 200);
    const beside = (fn) => {
      const opened = openDatabase(run.databasePath).db;
      try {
        return fn(opened);
      } finally {
        opened.close();
      }
    };
    /** Starts, answers the cache question with `texts` and submits an attempt of `username` beside the instance. */
    const writeBeside = (username, texts) =>
      beside((database) => {
        const { attemptId } = startAttempt(database, username, test.id);
        const attempt = () => database.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId);
        const view = writingView(database, attempt());
        const question = view.questions.find((q) => q.text.includes("cache"));
        saveAnswer(database, attempt(), question.n, question.answers.filter((a) => texts.includes(a.text.trim())).map((a) => a.token));
        submitAttempt(database, attempt());
        return attemptId;
      });
    const ben = writeBeside("wtc-ben", ["<p>A</p>", "<p>B</p>"]);
    const result = (attemptId) => beside((database) => ({ ...database.prepare("SELECT score, question_count FROM attempt WHERE id = ?").get(attemptId) }));
    assert.deepEqual(result(writing.attempt), { score: 0, question_count: 11 });
    assert.deepEqual(result(ben), { score: 10, question_count: 11 });
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${first.id}/end`, { method: "POST" })).status, 200);

    // The correction in the pool: B is wrong, C is right.
    const pool = (await fetchAs(teacher, `/exam/api/pool/questions/${poolId}`)).json;
    const saved = await fetchAs(teacher, `/exam/api/pool/questions/${poolId}`, {
      method: "PUT",
      body: {
        version: pool.version,
        categoryId: pool.categoryId,
        type: pool.type,
        nameDe: pool.nameDe,
        nameEn: pool.nameEn,
        textDe: pool.textDe,
        textEn: pool.textEn,
        answers: pool.answers.map(({ textDe, textEn }, index) => ({ textDe, textEn, correct: index !== 1 })),
      },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));

    // The test's page marks it; the form takes it over by the corrected solution, 7 for the earlier version, 10 for the new.
    const page = teacher.page;
    const item = `.sl-exam-test-questions > li[data-question="${row.id}"]`;
    await openPage(page, `/exam/tests/${test.id}`, `${item} .sl-exam-test-changed .sl-exam-test-take-over`);
    assert.equal(await page.$$eval(".sl-exam-test-changed", (marks) => marks.length), 1, "only the corrected question is marked");
    await click(page, `${item} .sl-exam-test-take-over`);
    await page.waitForSelector(`${item} .sl-exam-test-correction-form`, { timeout: 5000 });
    assert.match(await page.$eval(`${item} .sl-exam-test-correction-regraded`, (p) => p.textContent), /2 attempts are graded again/);
    await page.$eval(`${item} input[name=treatment][value=corrected]`, (input) => input.click());
    await page.$eval(`${item} input[name=earlierWeight]`, (input) => {
      input.value = "7";
    });
    await click(page, `${item} .sl-exam-test-correction-form button[type=submit]`);
    await page.waitForSelector(".sl-exam-test-versions .sl-exam-test-version", { timeout: 10000 });
    const versions = await page.evaluate(() =>
      [...document.querySelectorAll(".sl-exam-test-version")].map((section) => ({
        heading: section.querySelector("h4").textContent,
        treatment: section.querySelector(".sl-exam-test-version-treatment").value,
        weight: section.querySelector("input[type=number]").value,
      }))
    );
    assert.deepEqual(versions, [{ heading: "Earlier version · 2 attempts", treatment: "corrected", weight: "7" }]);
    assert.equal(await page.$$eval(".sl-exam-test-changed", (marks) => marks.length), 0, "nothing left to take over");
    assert.ok(await page.$(".sl-exam-test-own-total"), "the page says attempts with an earlier version have their own total");
    assert.deepEqual(result(writing.attempt), { score: 7, question_count: 8 }, "A and C count by the corrected solution, out of 8");
    assert.deepEqual(result(ben), { score: 0, question_count: 8 });

    // The make-up: Cara writes the corrected version.
    const makeup = await fetchAs(teacher, `/exam/api/tests/${test.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(makeup.status, 200, JSON.stringify(makeup.json));
    assert.deepEqual(makeup.json.participants, ["wtc-cara"]);
    const cara = writeBeside("wtc-cara", ["<p>A</p>", "<p>C</p>"]);
    assert.deepEqual(result(cara), { score: 10, question_count: 11 }, "the make-up is out of 11");
    await fetchAs(teacher, `/exam/api/sittings/${makeup.json.id}/end`, { method: "POST" });
    await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test-version");
    assert.equal(await page.$eval(`${item.replace(String(row.id), String((await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.questions.find((q) => q.questionId === poolId).id))} .sl-exam-test-version-held`, (p) => p.textContent), "current version · 1 attempt");

    // The first sitting's review: A and C marked correct.
    await openPage(student.page, `/exam/my/attempts/${writing.attempt}`, ".sl-exam-review-question");
    const reviewed = await student.page.evaluate(() => {
      const section = [...document.querySelectorAll(".sl-exam-review-question")].find((s) => s.textContent.includes("cache"));
      return {
        scored: section.classList.contains("sl-exam-review-scored"),
        correct: [...section.querySelectorAll(".sl-exam-review-answers li")].filter((li) => li.classList.contains("sl-exam-review-correct")).map((li) => li.textContent.replace(/[^ABC]/g, "")).sort(),
        summary: document.querySelector(".sl-exam-review-summary").textContent,
      };
    });
    assert.deepEqual([reviewed.scored, reviewed.correct], [true, ["A", "C"]]);
    assert.match(reviewed.summary, /7/);

    // The board solution: the corrected version, its shares over the one attempt that holds it.
    await openPage(page, `/exam/tests/${test.id}/solution`, ".sl-board-question");
    const slide = await page.evaluate(() => [...document.querySelectorAll(".sl-board-question")].find((s) => s.textContent.includes("cache"))?.querySelector(".sl-board-share")?.textContent ?? null);
    assert.match(slide, /100 % · 1 correct · 0 wrong · 0 blank/);

    // The gradebook: the shared student's 7 of 8.
    let entry;
    for (const semester of ["ws", "ss"]) {
      const sheet = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=${semester}`)).json;
      entry = sheet.students?.find((r) => r.username === studentName)?.results[`test-${test.id}`] ?? entry;
    }
    assert.ok(entry, "the result is in the gradebook");
    assert.deepEqual([entry.points, entry.value], [7, 7 / 8], "measured against the 8 its versions weigh");
  });
});

// The module's actions (`exam-ui-conventions`): buttons in one style, standing
// at the structure they act on, with their messages beside them.
describe("the module's actions", () => {
  let teacher;
  let student;
  let course;
  let gbClass;
  let questions;

  const catalogs = {
    en: JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "i18n", "en.json"), "utf8")),
    de: JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "i18n", "de.json"), "utf8")),
  };
  const text = (lang, key) => key.split(".").reduce((node, segment) => node[segment], catalogs[lang]);

  /** The action texts of design.md, Context, that were links before. */
  const actionKeys = [
    "exam.pool.importQuestions",
    "exam.pool.newQuestion",
    "exam.pool.edit",
    "exam.categories.backToPool",
    "exam.tests.liveViewLink",
    "exam.tests.classScreenLink",
    "exam.tests.addFromPool",
    "exam.tests.tryAsStudent",
    "exam.tests.boardSolution",
    "exam.tests.newTest",
    "exam.live.classScreenLink",
    "exam.classes.openGradebook",
    "exam.gradebook.configSheet",
    "exam.gradebook.gradingScale",
    "exam.gradebook.enterResults",
    "exam.import.downloadFormat",
  ];

  /** The texts of plain links - not drawn as module buttons - inside `.sl-exam` that name an action. */
  const actionLinks = (lang) =>
    teacher.page.evaluate(
      (texts) =>
        [...document.querySelectorAll(".sl-exam a:not(.sl-exam-action)")].map((a) => a.textContent.trim()).filter((shown) => texts.includes(shown)),
      actionKeys.map((key) => text(lang, key))
    );

  before(async () => {
    teacher = await sharedSession("teacher");
    student = await sharedSession("student");
    await setPreferences(teacher, {});
    await setPreferences(student, {});
    ({ gbClass, course, questions } = await examFixture(teacher));
  });

  after(async () => {
    await setPreferences(teacher, {}).catch(() => {});
  });

  test("no plain link names an action, in English or in German", async () => {
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Buttons only", questionIds: questions.map((q) => q.id) } })).json;
    const sitting = (
      await fetchAs(teacher, `/exam/api/tests/${created.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    const pages = [
      [`/exam/pool?course=${course.id}`, ".sl-exam-pool-questions tbody tr"],
      [`/exam/pool/questions/${questions[0].id}`, ".sl-exam-editor-back"],
      ["/exam/pool/import", ".sl-exam-import-format"],
      [`/exam/tests?course=${course.id}`, ".sl-exam-tests-new"],
      [`/exam/tests/${created.id}`, ".sl-exam-test-actions"],
      [`/exam/sittings/${sitting.id}/live`, ".sl-exam-live-screen-link"],
      [`/exam/courses/${course.id}`, ".sl-exam-course-gradebook"],
      [`/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-gradebook-actions"],
      [`/exam/courses/${course.id}/students/gb-other-student`, ".sl-exam-enter-results"],
    ];
    try {
      for (const lang of ["en", "de"]) {
        await setPreferences(teacher, lang === "en" ? {} : { lang: "de" });
        for (const [reference, drawn] of pages) {
          await openPage(teacher.page, `${reference}`, drawn);
          if (reference.startsWith("/exam/pool?")) {
            await click(teacher.page, ".sl-exam-pool-questions tbody tr");
            await teacher.page.waitForSelector(".sl-exam-pool-edit", { timeout: 10000 });
          }
          assert.deepEqual(await actionLinks(lang), [], `${reference} (${lang}) draws its actions as buttons`);
        }
      }
      await setPreferences(teacher, {});
      await openPage(teacher.page, `/exam/pool`, ".sl-exam-pool-questions tbody tr");
      assert.equal(await teacher.page.$$eval(".sl-exam-pool-questions tbody a", (links) => links.length), 0, "a question's name in the list is no link");
    } finally {
      await setPreferences(teacher, {});
      await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    }
  });

  test("every module button has the same font size and height, wherever it stands", async () => {
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Button sizes", questionIds: questions.map((q) => q.id) } })).json;
    const sitting = (
      await fetchAs(teacher, `/exam/api/tests/${created.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    const pages = [
      ["/exam/", ".sl-exam-home-courses"],
      // A teacher's class page has no rename or delete (an admin's); its roster's buttons are measured.
      [`/exam/classes/${gbClass.id}`, ".sl-exam-course-add"],
      [`/exam/pool?course=${course.id}`, ".sl-exam-pool-questions tbody tr"],
      [`/exam/pool/questions/${questions[0].id}`, ".sl-exam-editor-back"],
      ["/exam/pool/import", ".sl-exam-import-format"],
      [`/exam/tests?course=${course.id}`, ".sl-exam-tests-new"],
      [`/exam/tests/${created.id}`, ".sl-exam-test-actions"],
      [`/exam/sittings/${sitting.id}/live`, ".sl-exam-live-screen-link"],
      [`/exam/courses/${course.id}`, ".sl-exam-course-gradebook"],
      [`/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-gradebook-actions"],
      [`/exam/courses/${course.id}/students/gb-other-student`, ".sl-exam-enter-results"],
    ];
    const measured = [];
    try {
      for (const [reference, drawn] of pages) {
        await openPage(teacher.page, `${reference}`, drawn);
        if (reference.startsWith("/exam/pool?")) {
          await click(teacher.page, ".sl-exam-pool-questions tbody tr");
          await teacher.page.waitForSelector(".sl-exam-pool-edit", { timeout: 10000 });
        }
        // The tree's ⋯ buttons are compact on purpose; the Delete in their menu is a menu entry, not a button.
        const buttons = await teacher.page.$$eval(".sl-exam :is(.sl-exam-action, .sl-exam-primary):not(.sl-exam-tree-tool)", (elements) =>
          elements
            .filter((element) => element.offsetParent !== null)
            .map((element) => ({
              text: (element.getAttribute("aria-label") ?? element.textContent).trim().slice(0, 30),
              fontSize: getComputedStyle(element).fontSize,
              height: Math.round(element.getBoundingClientRect().height),
            }))
        );
        measured.push(...buttons.map((button) => ({ ...button, page: reference })));
      }
      const tally = (key) => measured.reduce((counts, button) => ({ ...counts, [button[key]]: (counts[button[key]] ?? 0) + 1 }), {});
      const odd = (key) => {
        const counts = tally(key);
        const usual = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
        return measured.filter((button) => String(button[key]) !== usual).map((button) => `${button.page} "${button.text}" ${button[key]}`);
      };
      console.log("button sizes", JSON.stringify({ fontSize: tally("fontSize"), height: tally("height") }));
      assert.deepEqual({ fontSize: odd("fontSize"), height: odd("height") }, { fontSize: [], height: [] }, "every button has the usual font size and height");
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    }
  });

  test("a test's head carries its state, its actions and a menu of Rename, Copy and Delete, and a refused sitting change is told at that sitting", async () => {
    // A fixed time of day: a start window closes on the day it opens, also when the check runs late at night.
    const tomorrowAt = (hour) => new Date((Math.floor(Date.now() / 86400000) + 1) * 86400000 + hour * 3600000).toISOString();
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Head", questionIds: questions.map((q) => q.id) } })).json;
    const sitting = (
      await fetchAs(teacher, `/exam/api/tests/${created.id}/sittings`, {
        method: "POST",
        body: { opensAt: tomorrowAt(9), closesAt: tomorrowAt(10), durationMinutes: 15 },
      })
    ).json;
    const page = teacher.page;
    try {
      await openPage(page, `/exam/tests/${created.id}`, ".sl-exam-test-menu");
      const head = await page.evaluate(() => ({
        state: [document.querySelector("#markdown-content h1 .sl-exam-state")?.dataset.state, document.querySelector("#markdown-content h1 .sl-exam-state")?.textContent],
        actions: [...document.querySelectorAll(".sl-exam-test-actions > *")].map((el) => el.className.match(/sl-exam-test-[\w-]+|sl-exam-menu-holder/)[0]),
        notes: document.querySelectorAll(".sl-exam-test > p.sl-exam-quiet").length,
        renameField: document.querySelector(".sl-exam-test input[name=name]") !== null,
      }));
      assert.deepEqual(
        head,
        { state: ["planned", "planned"], actions: ["sl-exam-test-preview", "sl-exam-test-solution", "sl-exam-test-add", "sl-exam-test-evaluation", "sl-exam-menu-holder"], notes: 0, renameField: false },
        "the title marks the state; with a sitting the test has a column, so its evaluation is among the actions, and the menu ends the line; no paragraph of notes, no name field on the page"
      );
      assert.deepEqual(
        { rename: await testMenuOffers(page, "rename"), copy: await testMenuOffers(page, "copy"), discard: await testMenuOffers(page, "discard"), delete: await testMenuOffers(page, "delete") },
        { rename: true, copy: true, discard: false, delete: true },
        "the menu of a test nobody has written"
      );

      // A start window in the past is refused; the reason stands at the sitting.
      const li = `${sittingRow(sitting.id)}`;
      await click(page, `${li} .sl-exam-sitting-edit`);
      await page.waitForSelector(".sl-exam-sitting-form sl-date-input[name=date]", { timeout: 10000 });
      await page.$eval(".sl-exam-sitting-form sl-date-input[name=date]", (input) => {
        input.value = "2020-01-07";
        input.dispatchEvent(new Event("change"));
      });
      await click(page, ".sl-exam-sitting-form button[type=submit]");
      await page.waitForFunction((selector) => document.querySelector(selector)?.textContent, { timeout: 10000 }, sittingMessage(sitting.id));
      assert.equal(await page.$eval(".sl-exam-test > .sl-exam-message", (el) => el.textContent), "", "not in the page's message line");
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    }
  });

  test("the course page's Grading scale opens the scale; no tab of the bar is marked there", async () => {
    await openPage(teacher.page, `/exam/courses/${course.id}`, "sl-exam-course .sl-exam-course-scale");
    await Promise.all([teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(teacher.page, "sl-exam-course .sl-exam-course-scale")]);
    assert.equal(new URL(teacher.page.url()).pathname, "/exam/scale");
    await teacher.page.waitForSelector(".sl-exam-bar", { visible: true });
    assert.equal(await teacher.page.$(".sl-exam-bar [aria-current='page']"), null);
  });

  test("the grading scale saves as it changes, without a button, and only while it is a valid scale", async () => {
    const page = teacher.page;
    const scaleApi = `/exam/api/courses/${course.id}/scale`;
    const original = (await fetchAs(teacher, scaleApi)).json;
    const stored = async (grade) => (await fetchAs(teacher, scaleApi)).json.find((row) => row.grade === grade).minPercent;
    const field = (grade) => `sl-exam-scale input[aria-label="${text("en", "exam.gradebook.gradeFrom").replace("{grade}", grade)}"]`;
    /** Types `value` into grade's field and leaves it, which fires its `change`. */
    const enter = async (grade, value) => {
      await page.$eval(field(grade), (input) => {
        input.focus();
        input.select();
      });
      await page.keyboard.type(value);
      await page.keyboard.press("Tab");
    };
    const waitFor = async (condition, what) => {
      const until = Date.now() + 10000;
      while (!(await condition())) {
        if (Date.now() > until) assert.fail(`timed out: ${what}`);
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    };
    try {
      await openPage(page, `/exam/scale?course=${course.id}`, field(2));
      assert.ok((await page.title()).includes(course.subject), "the browser's title names the course; the heading names the page (exam-breadcrumb-and-start-page D6)");
      assert.equal(await page.$$eval("sl-exam-scale button", (buttons) => buttons.length), 0, "the scale has no Save button");
      assert.deepEqual(
        await page.$$eval(".sl-exam-scale tbody tr", (rows) => rows.map((row) => row.dataset.tone ?? null)),
        ["grade-1", "grade-2", "grade-3", "grade-4", "grade-5"],
        "the scale shows the grade colours: light green, dark green, yellow, orange, red"
      );
      const status = () => page.$eval("sl-exam-scale .sl-exam-save-status", (el) => [el.dataset.state, el.querySelector(".sl-exam-save-text").textContent]);
      assert.deepEqual(await status(), ["saved", "Everything is saved"], "it says that nothing is left to save");

      await enter(2, "74.5");
      await waitFor(async () => (await stored(2)) === 74.5, "a valid threshold is stored on leaving the field");
      await waitFor(async () => (await status())[0] === "saved", "the scale says it was saved");

      await enter(2, "95");
      await waitFor(async () => (await status())[0] === "refused", "the scale says that a change is not saved");
      assert.deepEqual(await status(), ["refused", "1 field is not saved"]);
      assert.equal(
        await page.$eval("sl-exam-scale .sl-exam-reason", (p) => p.textContent),
        text("en", "exam.errors.gradebook.thresholdOrder").replace("{grade}", "2").replace("{better}", "1")
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
      assert.equal(await stored(2), 74.5, "an invalid scale is not stored");
    } finally {
      const thresholds = Object.fromEntries(original.filter((row) => row.grade < 5).map((row) => [row.grade, row.minPercent]));
      assert.equal((await fetchAs(teacher, scaleApi, { method: "PUT", body: { thresholds } })).status, 200);
    }
  });

  test("the student's page in a course says whether everything is saved", async () => {
    const overview = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    await openPage(teacher.page, `/exam/courses/${course.id}/students/${overview.students[0].username}`, "sl-exam-gradebook-student .sl-exam-save-status");
    assert.equal(await teacher.page.$eval("sl-exam-gradebook-student .sl-exam-save-status .sl-exam-save-text", (el) => el.textContent), text("en", "exam.frame.allSaved"));
  });

  test("with a course in the bar, every pool row's box follows the row's choice", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool?course=${course.id}`, ".sl-exam-pool-questions tbody tr .sl-exam-pool-box");
    // A free-text question of the shared pool has no box for an online test (`offline-test-questions`): only rows with one.
    const state = () =>
      page.$$eval(".sl-exam-pool-questions tbody tr", (rows) =>
        rows.filter((row) => row.querySelector(".sl-exam-pool-box")).map((row) => [row.getAttribute("aria-selected"), row.querySelector(".sl-exam-pool-box").checked])
      );
    assert.ok((await state()).every(([selected, checked]) => selected === "false" && checked === false));
    const first = await page.$eval(".sl-exam-pool-questions tbody tr:has(.sl-exam-pool-box)", (row) => row.dataset.question);
    await click(page, `.sl-exam-pool-questions tr[data-question="${first}"] td:nth-child(2)`);
    assert.deepEqual((await state())[0], ["true", true], "a click on the row ticks its box");
    await click(page, `.sl-exam-pool-questions tr[data-question="${first}"] .sl-exam-pool-box`);
    assert.deepEqual((await state())[0], ["false", false], "a click on the box unchooses the row");
    await openPage(page, `/exam/pool`, ".sl-exam-pool-questions tbody tr");
    assert.equal(await page.$$eval(".sl-exam-pool-box", (boxes) => boxes.length), 0, "without a course, no boxes");
  });

  test("New question is offered with all categories shown, and the editor then asks for a category", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool`, ".sl-exam-pool-new");
    assert.equal(await page.$eval(".sl-exam-pool-new", (a) => a.hidden || a.offsetParent === null), false, "New question is shown without a chosen category");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-pool-new")]);
    await page.waitForSelector(".sl-exam-editor select[name=categoryId]", { visible: true, timeout: 20000 });
    assert.deepEqual(
      await page.$eval(".sl-exam-editor select[name=categoryId]", (select) => [select.value, select.required, select.validity.valid]),
      ["", true, false],
      "no category is chosen, and the form is not sent without one"
    );
  });

  test("a checked import offers Import above its preview", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/pool/import`, "#markdown-content");
    const input = await page.waitForSelector(".sl-exam-import input[type=file]", { timeout: 20000 });
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), "sl-import-")), "order.md");
    writeFileSync(
      file,
      [
        "---",
        "format: safelearn-questions/1",
        "---",
        "",
        "# Import-Checks / Reihenfolge",
        "en: Import checks / Order",
        "",
        "## Oben",
        "en: Above",
        "type: multichoiceset",
        "",
        "### de",
        "",
        "Wo steht der Knopf? (1 richtige Antwort)",
        "",
        "- [x] `oben`",
        "- [ ] `unten`",
        "",
        "### en",
        "",
        "Where is the button? (1 correct answer)",
        "",
        "- [x] `above`",
        "- [ ] `below`",
        "",
      ].join("\n")
    );
    await input.uploadFile(file);
    await page.waitForSelector(".sl-exam-import-go, .sl-exam-import-problem-list", { timeout: 20000 });
    const problems = await page.$$eval(".sl-exam-import-problem-list li", (items) => items.map((li) => li.textContent));
    assert.deepEqual(problems, [], "the file is accepted");
    assert.ok(
      await page.$eval(".sl-exam-import-go", (button) => Boolean(button.compareDocumentPosition(document.querySelector(".sl-exam-import-preview table")) & Node.DOCUMENT_POSITION_FOLLOWING)),
      "Import stands above the preview table"
    );
  });

  test("the sheet: the grade cell's popover saves the private note and the feedback, one popover at a time, Escape back to the cell, and the arrows never reach the grade cell", async () => {
    const grade = (username, body) => fetchAs(teacher, `/exam/api/courses/${course.id}/grades/${username}/ws`, { method: "PUT", body });
    const rows = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.students.filter((r) => !r.leftAt);
    const [first, second] = [rows.find((r) => r.username === "gb-other-student"), rows.find((r) => r.username !== "gb-other-student")].map((r) => r?.username);
    assert.ok(first && second, "two students on the roster");
    // What earlier checks left in these semesters comes back afterwards.
    const kept = Object.fromEntries(rows.filter((r) => [first, second].includes(r.username)).map((r) => [r.username, { privateNote: r.privateNote, feedback: r.feedback }]));
    assert.equal((await grade(first, { privateNote: "came late twice", feedback: null })).status, 200);
    assert.equal((await grade(second, { privateNote: null, feedback: null })).status, 200);
    const page = teacher.page;
    const openPopovers = () => page.$$eval(".sl-exam-sheet .sl-exam-grade-popover", (popovers) => popovers.map((popover) => popover.dataset.gradeOf));
    try {
      await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, "#markdown-content");
      await page.waitForSelector(studentRow(second), { timeout: 20000 });
      const marks = async (u) => {
        const cell = await readGradeCell(page, u);
        return [cell.privateNote, cell.feedback];
      };
      assert.deepEqual(await marks(first), [true, false], "the lock is filled, the bubble is not");
      assert.match((await readGradeCell(page, first)).title, /came late twice/, "the hover names the text");
      assert.equal(await page.$(gradePanel(first)), null);

      // A tap opens the texts, readable without hovering.
      const firstPanel = await openGradeCell(page, first, { tap: true });
      assert.equal(await page.$eval(`${firstPanel} textarea[data-part="privateNote"]`, (t) => t.value), "came late twice");
      assert.equal(await page.$eval(gradeButton(first), (button) => button.getAttribute("aria-expanded")), "true");

      // Another student's cell: one popover at a time.
      const secondPanel = await openGradeCell(page, second);
      assert.deepEqual(await openPopovers(), [second], "the first student's popover closed");
      assert.equal(await page.$eval(gradeButton(first), (button) => button.getAttribute("aria-expanded")), "false");

      // The feedback of the second student, saved by leaving it.
      const feedback = `${secondPanel} textarea[data-part="feedback"]`;
      await click(page, feedback);
      await page.keyboard.type("Gut gemacht!");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Weiter so");
      await page.keyboard.press("Tab");
      await eventually(() => marks(second), (seen) => seen[1] === true, { timeout: 20000 });
      const stored = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.students.find((r) => r.username === second);
      assert.deepEqual([stored.feedback, stored.privateNote], ["Gut gemacht!\nWeiter so", null], "saved by leaving it, with its line break");
      assert.deepEqual(await marks(second), [false, true]);

      // Escape closes it and returns the focus to the grade cell.
      await page.focus(feedback);
      await page.keyboard.press("Escape");
      assert.deepEqual(await openPopovers(), [], "closed");
      assert.equal(await page.evaluate((s) => document.activeElement === document.querySelector(s), gradeButton(second)), true, "the focus is back on the grade cell");

      // Down the class: the arrows move between result fields and never into a grade cell.
      const firstField = await page.$eval(studentRow(second), (tr) => {
        const input = tr.querySelector("input.sl-exam-cell");
        return input ? `input.sl-exam-cell[data-assessment="${input.dataset.assessment}"][data-student="${input.dataset.student}"]` : null;
      });
      if (firstField) {
        await page.focus(firstField);
        await page.keyboard.press("Home");
        for (const key of ["ArrowLeft", "ArrowUp", "ArrowDown", "ArrowLeft"]) {
          await page.keyboard.press(key);
          const at = await page.evaluate(() => document.activeElement?.className ?? "");
          assert.doesNotMatch(at, /sl-exam-grade-button/, `${key} does not reach the grade cell`);
        }
        assert.deepEqual(await openPopovers(), [], "and opens no grade popover");
      }
    } finally {
      await grade(first, kept[first]);
      await grade(second, kept[second]);
    }
  });

  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  test("a request the server answers with an empty 401 - an ended session - loads the page anew, into the login", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-sheet");
    const path = `/exam/api/courses/${course.id}/assessments`;
    let refused = 0;
    // The harness leaves the path unanswered (`whileUnanswered`); this answers it as a server whose session ended.
    const endSession = (request) => {
      if (new URL(request.url()).pathname === path && request.method() === "POST") {
        refused++;
        request.respond({ status: 401, body: "" }).catch(() => {});
      }
    };
    page.on("request", endSession);
    try {
      await whileUnanswered(teacher, path, async () => {
        await click(page, 'button.sl-exam-add[aria-label="Add a column to Homework"]');
        await page.waitForSelector("dialog[open] input[name=name]");
        await page.type("dialog[open] input[name=name]", "After the session");
        await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }), click(page, "dialog[open] button[type=submit]")]);
      });
      assert.equal(refused, 1, "the request was answered with 401");
      assert.equal(new URL(page.url()).pathname, `/exam/courses/${course.id}/gradebook`, "the page is loaded anew (with a session, the server serves it again)");
    } finally {
      page.off("request", endSession);
    }
    const left = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json.columns.find((c) => c.name === "After the session");
    assert.equal(left, undefined, "nothing was stored");
  });

  test("the calendar of the new column's date stands out over the dialog, which does not scroll", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-sheet");
    await click(page, 'button.sl-exam-add[aria-label="Add a column to Homework"]');
    await page.waitForSelector("dialog[open] sl-date-input .sl-date-input-toggle");
    await click(page, "dialog[open] sl-date-input .sl-date-input-toggle");
    await page.waitForSelector("dialog[open] .sl-date-input-popup:not([hidden]) [role=grid]", { timeout: 5000 });
    const seen = await page.$eval("dialog[open]", (dialog) => {
      const popup = dialog.querySelector(".sl-date-input-popup").getBoundingClientRect();
      const hit = document.elementFromPoint(popup.left + popup.width / 2, popup.bottom - 4);
      return {
        scrolls: dialog.scrollHeight > dialog.clientHeight && getComputedStyle(dialog).overflowY !== "visible",
        inWindow: popup.top >= 0 && popup.bottom <= window.innerHeight,
        reachable: dialog.querySelector(".sl-date-input-popup").contains(hit),
      };
    });
    assert.deepEqual(seen, { scrolls: false, inWindow: true, reachable: true }, "the whole calendar is shown and clickable, without scrolling the dialog");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  });

  // ------------------------------------------- missing actions (phase 4)

  /** A test of the pool's questions with a sitting open since `openedAgo` minutes, closing in `closesIn`. */
  async function openSitting(name, { openedAgo = 1, closesIn = 50, minutes = 15 } = {}) {
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.map((q) => q.id) } })).json;
    const sitting = await fetchAs(teacher, `/exam/api/tests/${created.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - openedAgo * 60000).toISOString(), closesAt: new Date(Date.now() + closesIn * 60000).toISOString(), durationMinutes: minutes },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    return { test: created, sitting: sitting.json };
  }

  /** The live view of `sitting` on the teacher's page, streaming. */
  async function openLive(sitting) {
    await openPage(teacher.page, `/exam/sittings/${sitting.id}/live`, "#markdown-content");
    await teacher.page.waitForFunction(() => document.querySelector("sl-exam-live")?.dataset.mode === "stream", { timeout: 20000 });
  }

  /** A countdown's "m:ss" or "h:mm:ss" in seconds. */
  const seconds = (text) => text.split(":").map(Number).reduce((sum, part) => sum * 60 + part, 0);

  test("a course created for the check is renamed and deleted at its head, and the bar follows", async () => {
    const created = (await fetchAs(teacher, `/exam/api/classes/${gbClass.id}/courses`, { method: "POST", body: { subject: "ZZx" } })).json;
    const page = teacher.page;
    await openPage(page, `/exam/courses/${created.id}`, ".sl-exam-course-actions .sl-exam-record-rename");
    await click(page, ".sl-exam-course-actions .sl-exam-record-rename");
    await page.$eval(".sl-exam-course-actions input", (input) => {
      input.value = "";
    });
    await page.type(".sl-exam-course-actions input", "ZZ");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);
    await page.waitForSelector(".sl-exam-bar", { visible: true, timeout: 20000 });
    assert.equal((await readBar(page)).course.chosen, "ZZ", "the bar shows the new name");
    assert.match(await page.title(), /ZZ – Course$/, "and so does the browser's title");

    await page.waitForSelector(".sl-exam-course-actions .sl-exam-record-delete", { visible: true, timeout: 20000 });
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      confirmInDialog(page, ".sl-exam-course-actions .sl-exam-record-delete", { between: (said) => assert.match(said.title, /^Delete course ZZ of /) }),
    ]);
    assert.equal(new URL(page.url()).pathname, `/exam/classes/${gbClass.id}`, "the class page opens");
    assert.equal((await fetchAs(teacher, `/exam/api/courses/${created.id}`)).status, 404, "the course is gone");
  });

  test("deleting a course with a result is refused, with the reason in the dialog", async () => {
    const created = (await fetchAs(teacher, `/exam/api/classes/${gbClass.id}/courses`, { method: "POST", body: { subject: "ZR" } })).json;
    const column = (await fetchAs(teacher, `/exam/api/courses/${created.id}/assessments`, { method: "POST", body: { kind: "test", name: "Kept", date: "2026-10-20", maxPoints: 10 } })).json;
    assert.equal((await fetchAs(teacher, `/exam/api/assessments/${column.id}/results/gb-other-student`, { method: "PUT", body: { points: 4 } })).status, 200);
    const page = teacher.page;
    try {
      await openPage(page, `/exam/courses/${created.id}`, "#markdown-content");
      const remove = ".sl-exam-course-actions .sl-exam-record-delete";
      await page.waitForSelector(remove, { timeout: 20000 });
      await confirmInDialog(page, remove);
      await page.waitForFunction(() => document.querySelector("dialog[open] .sl-exam-danger-refusal")?.textContent, { timeout: 10000 });
      assert.match(await page.$eval("dialog[open] .sl-exam-danger-refusal", (el) => el.textContent), /gradebook columns 1, results 1/);
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${created.id}`)).status, 200, "nothing changed");
    } finally {
      await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/courses/${created.id}`, { method: "DELETE" });
    }
  });

  test("End now in the live view submits the attempt of a student who is writing", async () => {
    const { test, sitting } = await openSitting("Ended early");
    const started = await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const row = `sl-exam-live tr[data-username="${student.username.toLowerCase()}"]`;
    await openLive(sitting);
    await teacher.page.waitForSelector(`${row}[data-status="writing"]`, { timeout: 20000 });
    await teacher.page.waitForSelector(".sl-exam-live-end", { visible: true, timeout: 10000 });
    await confirmInDialog(teacher.page, ".sl-exam-live-end", {
      between: (said) => assert.deepEqual([said.title, said.losses], ["End the sitting now?", ["1 running attempt is submitted as it stands now"]]),
    });
    await teacher.page.waitForSelector(`${row}[data-status="submitted"]`, { timeout: 15000 });
    assert.ok(database((db) => db.prepare("SELECT submitted_at FROM attempt WHERE id = ?").get(started.json.attempt).submitted_at), "submitted on the server");
  });

  test("Discard test on the test's page takes the student off the attempt, closes its open live view and leaves the test without a sitting, editable again", async () => {
    const { test, sitting } = await openSitting("Discarded");
    let discarded = false;
    // The live view stays open in a tab of its own while the test's page discards (test-page-and-live-view D6).
    const live = await teacher.context.newPage();
    try {
      const started = await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" });
      assert.equal(started.status, 200, JSON.stringify(started.json));
      // The student's page resumes the attempt, behind the gate to full screen.
      await openPage(student.page, "/exam/my", ".sl-exam-writing");
      const row = `sl-exam-live tr[data-username="${student.username.toLowerCase()}"]`;
      await openPage(live, `/exam/sittings/${sitting.id}/live`, `${row}[data-status="writing"]`);
      assert.equal(await live.$(".sl-exam-live-discard"), null, "the live view itself offers no Discard");
      // A tab in the background draws nothing: the test's page comes to the front.
      await teacher.page.bringToFront();
      await openPage(teacher.page, `/exam/tests/${test.id}`, ".sl-exam-test");
      await confirmInDialog(teacher.page, await testMenuItem(teacher.page, "discard"), {
        between: (said) => assert.deepEqual([said.title, said.losses, said.confirm], ["Discard the test “Discarded”?", ["1 result"], "Delete 1 result"]),
      });
      discarded = true;
      await live.waitForSelector(".sl-exam-live-discarded", { timeout: 15000 });
      assert.equal(await live.$eval(".sl-exam-live-back", (a) => new URL(a.href).pathname), `/exam/tests/${test.id}`, "the way back to the test");

      await student.page.bringToFront();
      await student.page.waitForSelector(".sl-exam-attempt-discarded", { timeout: 15000 });
      assert.equal(await student.page.$(".sl-exam-writing"), null, "the attempt is gone from the page");
      assert.equal(await student.page.evaluate(() => document.fullscreenElement), null, "out of full screen");
      const save = await fetchAs(student, `/exam/api/attempts/${started.json.attempt}/questions/1`, { method: "PUT", body: { tokens: [] } });
      assert.equal(save.status, 404, "a later save is refused");

      const gradebook = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
      assert.ok(!gradebook.columns.some((column) => column.testId === test.id), "no gradebook column for the test");

      await openPage(teacher.page, `/exam/tests/${test.id}`, ".sl-exam-test-sittings-section");
      assert.equal(await teacher.page.$(sittingRow()), null, "no sitting left");
      assert.ok(await teacher.page.$(".sl-exam-test-remove"), "its questions can be changed again");
      const renamed = await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "PUT", body: { name: "Discarded, fixed", questionIds: questions.slice(1).map((q) => q.id) } });
      assert.equal(renamed.status, 200, JSON.stringify(renamed.json));
    } finally {
      if (!discarded) {
        const attempt = database((db) => db.prepare("SELECT id FROM attempt WHERE test_id = ?").get(test.id)?.id);
        if (attempt) await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" });
      } else await fetchAs(teacher, `/exam/api/tests/${test.id}`, { method: "DELETE" });
      await live.close();
    }
  });

  test("a make-up is for whoever has not written, a ticked retake writes again, and a test that is over is discarded from its page", async () => {
    const username = student.username.toLowerCase();
    const { test, sitting } = await openSitting("Make-up for the rest");
    const offline = (await fetchAs(teacher, `/exam/api/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "Make-up on paper", durationMinutes: 50, gradebookKind: "test" } })).json;
    try {
      const first = await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" });
      assert.equal(first.status, 200, JSON.stringify(first.json));
      assert.equal((await fetchAs(student, `/exam/api/attempts/${first.json.attempt}/submit`, { method: "POST" })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.id}/end`, { method: "POST" })).status, 200);

      // The form names only who has written, each with a retake box; nobody else is chosen.
      const page = teacher.page;
      await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test-sittings");
      await planMakeup(page);
      await page.waitForSelector(".sl-exam-sitting-form input[name=retake]", { timeout: 10000 });
      assert.deepEqual(await page.$$eval(".sl-exam-sitting-form input[name=retake]", (boxes) => boxes.map((box) => box.value)), [username], "only the one who wrote");
      assert.equal(await page.$(".sl-exam-sitting-form input[name=participant]"), null, "no choice of participants");
      assert.equal(await page.$(".sl-exam-sitting-form input[name=whole]"), null);
      await click(page, ".sl-exam-sitting-form input[name=retake]");
      await click(page, ".sl-exam-sitting-form button[type=submit]");
      // Wherever it stands: the proposed start may lie before the first sitting's, depending on the time of day.
      await page.waitForSelector(".sl-exam-test-sittings .sl-exam-sitting-retake-list", { timeout: 15000 });
      const makeup = (await fetchAs(teacher, `/exam/api/tests/${test.id}`)).json.sittings.find((s) => s.makeup);
      assert.deepEqual([makeup.participants, makeup.retakes], [[gbOther, username].sort(), [username]], "the one who did not write, and the retake");

      // Opened now: the retake starts anew, and the first result is gone.
      database((db) => db.prepare("UPDATE sitting SET opens_at = ? WHERE id = ?").run(new Date(Date.now() - 1000).toISOString(), makeup.id));
      const again = await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" });
      assert.equal(again.status, 200, JSON.stringify(again.json));
      const rows = database((db) => db.prepare("SELECT sitting_id, submitted_at FROM attempt WHERE test_id = ? AND username = ?").all(test.id, username).map((row) => ({ ...row })));
      assert.deepEqual(rows, [{ sitting_id: makeup.id, submitted_at: null }], "only the new attempt, running");
      await openLive(makeup);
      await page.waitForSelector(`sl-exam-live tr[data-username="${username}"] .sl-exam-retake-mark`, { timeout: 20000 });
      assert.equal((await fetchAs(student, `/exam/api/attempts/${again.json.attempt}/submit`, { method: "POST" })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${makeup.id}/end`, { method: "POST" })).status, 200);

      // An online test that is over is discarded from its page, the count in the dialog.
      await openPage(page, `/exam/tests/${test.id}`, ".sl-exam-test");
      await confirmInDialog(page, await testMenuItem(page, "discard"), { between: (said) => assert.deepEqual([said.losses, said.confirm], [["1 result"], "Delete 1 result"]) });
      await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 15000 }, sittingRow());
      assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE test_id = ?").get(test.id).n), 0);

      // Offline: the absent student is in the make-up's attendance table, and the test is discarded with its entry.
      const planned = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 3600000).toISOString() } });
      assert.equal(planned.status, 200, JSON.stringify(planned.json));
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${planned.json.id}/participants/${gbOther}`, { method: "PUT", body: { present: false } })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${planned.json.id}/start`, { method: "POST" })).status, 200);
      // Over: started two minutes back and closed a second ago.
      database((db) =>
        db.prepare("UPDATE sitting SET started_at = ?, opens_at = ?, closes_at = ? WHERE id = ?").run(new Date(Date.now() - 120000).toISOString(), new Date(Date.now() - 120000).toISOString(), new Date(Date.now() - 1000).toISOString(), planned.json.id)
      );
      const paperMakeup = await fetchAs(teacher, `/exam/api/tests/${offline.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 2 * 3600000).toISOString() } });
      assert.equal(paperMakeup.status, 200, JSON.stringify(paperMakeup.json));
      await openPage(page, `/exam/sittings/${paperMakeup.json.id}/live`, `tr[data-username="${gbOther}"]`);
      assert.deepEqual(await page.$$eval("sl-exam-live tbody tr", (all) => all.map((row) => row.dataset.username)), [gbOther], "the absent student, nobody else");
      assert.equal((await fetchAs(teacher, `/exam/api/sittings/${paperMakeup.json.id}`, { method: "DELETE" })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/assessments/${offline.assessmentId}/results/${username}`, { method: "PUT", body: { percent: 40 } })).status, 200);
      await openPage(page, `/exam/tests/${offline.id}`, ".sl-exam-test");
      await confirmInDialog(page, await testMenuItem(page, "discard"), { between: (said) => assert.deepEqual([said.losses, said.confirm], [["1 result"], "Delete 1 result"]) });
      await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 15000 }, sittingRow());
      assert.equal(database((db) => db.prepare("SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id = ?").get(offline.assessmentId).n), 0, "the column has no result left");
    } finally {
      for (const id of [test.id, offline.id]) {
        for (const attempt of database((db) => db.prepare("SELECT id FROM attempt WHERE test_id = ? AND submitted_at IS NULL").all(id).map((row) => row.id))) {
          await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" });
        }
      }
      if (offline.assessmentId) await fetchAs(teacher, `/exam/api/assessments/${offline.assessmentId}/results/${username}`, { method: "DELETE" });
      await fetchAs(teacher, `/exam/api/tests/${offline.id}`, { method: "DELETE" });
    }
  });

  test("Extend writing time in the live view gives the writing student the longer time, and each extension shows only while it applies", async () => {
    const { test, sitting } = await openSitting("Extended", { openedAgo: 1, closesIn: 3, minutes: 10 });
    const { test: unstarted } = await openSitting("Extended, never started", { openedAgo: 1, closesIn: 3, minutes: 10 });
    const shown = (selector) => teacher.page.$eval(selector, (el) => el.offsetParent !== null);
    const left = async () => {
      await openPage(student.page, `/exam/my`, ".sl-exam-countdown");
      await student.page.waitForFunction(() => /\d:\d\d/.test(document.querySelector(".sl-exam-countdown").textContent), { timeout: 10000 });
      return seconds(await student.page.$eval(".sl-exam-countdown", (el) => el.textContent));
    };
    let submitted = false;
    try {
      await openLive(sitting);
      await teacher.page.waitForSelector(".sl-exam-live-extend-start", { visible: true, timeout: 10000 });
      assert.equal(await shown(".sl-exam-live-extend-writing"), false, "nobody writes yet: no writing time to extend");
      assert.equal(await teacher.page.$(".sl-exam-live-extend"), null, "no single Extend for an online sitting");
      assert.equal((await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).status, 200);
      await teacher.page.waitForSelector(".sl-exam-live-extend-writing", { visible: true, timeout: 10000 });
      const before = await left();
      assert.ok(before > 9 * 60 && before <= 10 * 60, `the full ten minutes, past the start window's three: ${before} s`);
      const deadline = () => database((db) => db.prepare("SELECT deadline FROM attempt WHERE test_id = ?").get(test.id).deadline);
      const stored = deadline();
      await extend(teacher.page, "writing", 5);
      const until = Date.now() + 10000;
      while (deadline() === stored) {
        assert.ok(Date.now() < until, "the extension is stored");
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      assert.equal(Date.parse(deadline()) - Date.parse(stored), 5 * 60000);
      assert.equal(await teacher.page.$eval(".sl-exam-live-window-message", (el) => el.textContent), "", "no refusal");
      const after = await left();
      assert.ok(after > before + 4 * 60, `the attempt page shows the longer time: ${before} s, then ${after} s`);
      // Another amount: Other… shows one minutes field, labelled with its unit, and the same buttons with that amount (test-page-and-live-view D6).
      const fiveMore = deadline();
      await extend(teacher.page, "writing", 12);
      const later = Date.now() + 10000;
      while (deadline() === fiveMore) {
        assert.ok(Date.now() < later, "the second extension is stored");
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      assert.equal(Date.parse(deadline()) - Date.parse(fiveMore), 12 * 60000, "the other amount, 12 minutes");
      assert.deepEqual(
        await teacher.page.evaluate(() => {
          const field = document.querySelector(".sl-exam-live-extend-minutes");
          return { unit: field.closest(".sl-exam-live-extend-other-panel").textContent.includes("min"), label: Boolean(field.labels?.[0]?.textContent.trim()) };
        }),
        { unit: true, label: true },
        "the minutes field is labelled and names its unit"
      );

      // The start windows close: the started student writes on, the other no longer sees the test.
      database((db) => db.prepare("UPDATE sitting SET closes_at = ? WHERE test_id IN (?, ?)").run(new Date(Date.now() - 1000).toISOString(), test.id, unstarted.id));
      await teacher.page.evaluate(() => document.querySelector("sl-exam-live").poll());
      await teacher.page.waitForFunction(() => [...document.querySelectorAll(".sl-exam-live-extend-start, .sl-exam-live-extend-start-by")].every((button) => button.offsetParent === null), { timeout: 10000 });
      const head = await teacher.page.evaluate(() => ({
        badge: document.querySelector(".sl-exam-live-badge").textContent,
        window: document.querySelector(".sl-exam-live-window").textContent,
        ends: document.querySelector(".sl-exam-live-ends").textContent,
      }));
      assert.equal(head.badge, "Live", "open while an attempt runs");
      assert.match(head.window, /start window closed$/, head.window);
      assert.match(head.ends, /^time runs out at \d{1,2}:\d\d at the latest$/, head.ends);
      assert.equal(await shown(".sl-exam-live-extend-writing"), true, "the writing time can still be extended");
      const open = (await fetchAs(student, "/exam/api/my/tests")).json.tests.map((entry) => entry.testId);
      assert.ok(open.includes(test.id), "the started test is still the student's");
      assert.ok(!open.includes(unstarted.id), "the one not started is gone");
      assert.equal((await fetchAs(student, `/exam/api/tests/${unstarted.id}/attempt`, { method: "POST" })).status, 404, "and cannot be started");
      assert.equal((await fetchAs(student, `/exam/api/tests/${test.id}/attempt`, { method: "POST" })).status, 200, "the started one resumes");

      const attempt = database((db) => db.prepare("SELECT id FROM attempt WHERE test_id = ?").get(test.id).id);
      await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" });
      submitted = true;
      await teacher.page.waitForFunction(() => document.querySelector(".sl-exam-live-badge").textContent === "Over", { timeout: 15000 });
      assert.equal(await shown(".sl-exam-live-window-actions"), false, "nothing to end or extend once the last one submitted");
      assert.equal(await teacher.page.$eval(".sl-exam-live-ends", (el) => el.textContent), "everyone's time has run out");
    } finally {
      if (!submitted) {
        const attempt = database((db) => db.prepare("SELECT id FROM attempt WHERE test_id = ?").get(test.id)?.id);
        if (attempt) await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" });
      }
    }
  });

  test("the student page leads to the next and previous student, keeping the semester, and back to the sheet", async () => {
    const page = teacher.page;
    const overview = (await fetchAs(teacher, `/exam/api/courses/${course.id}/gradebook?semester=ws`)).json;
    const [first, second] = overview.students.map((row) => row.username);
    await openPage(page, `/exam/courses/${course.id}/students/${first}?semester=ws`, ".sl-exam-student-back");
    assert.equal(await page.$(".sl-exam-student-previous"), null, "the first has no previous");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-student-next")]);
    assert.equal(`${new URL(page.url()).pathname}${new URL(page.url()).search}`, `/exam/courses/${course.id}/students/${second}?semester=ws`);
    await page.waitForSelector(".sl-exam-student-previous", { visible: true, timeout: 20000 });
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-student-previous")]);
    assert.equal(new URL(page.url()).pathname, `/exam/courses/${course.id}/students/${first}`);
    await page.waitForSelector(".sl-exam-student-back", { visible: true, timeout: 20000 });
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-student-back")]);
    assert.equal(`${new URL(page.url()).pathname}${new URL(page.url()).search}`, `/exam/courses/${course.id}/gradebook?semester=ws`);
  });

  test("an empty roster's gradebook leads to the class's roster", async () => {
    const year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    const klass = (await createClassFor(teacher, year.id, { name: "9xempty", students: [] })).json;
    const empty = (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject: "LEER" } })).json;
    const page = teacher.page;
    try {
      await openPage(page, `/exam/courses/${empty.id}/gradebook`, ".sl-exam-to-roster");
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-to-roster")]);
      assert.equal(new URL(page.url()).pathname, `/exam/classes/${klass.id}`);
    } finally {
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${empty.id}`, { method: "DELETE" })).status, 200);
      assert.equal((await fetchAs(teacher, `/exam/api/classes/${klass.id}`, { method: "DELETE" })).status, 403, "deleting a class is an admin's");
      assert.equal((await deleteClassAsAdmin(klass.id)).status, 200, "a class without courses goes");
    }
  });

});

// The interface in the reader's language and format (`ui-language`,
// `locale-formats`). The demo accounts are shared, so every check here writes
// the preferences it depends on and the block puts both back to the baseline
// (English, de-AT) when it ends, whatever happened.
describe("the interface in the reader's language and format", () => {
  let student;
  let teacher;
  let course;
  let column;
  let questions;

  const catalogs = {
    en: JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "i18n", "en.json"), "utf8")),
    de: JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "i18n", "de.json"), "utf8")),
  };
  /** A text as the catalog of `lang` writes it, parameters left as they are. */
  const text = (lang, key) => key.split(".").reduce((node, segment) => node[segment], catalogs[lang]);

  const gradebookPage = () => `${applicationUrl}/exam/courses/${course.id}/gradebook?semester=ws`;

  /** The gradebook in the teacher's page, once the sheet is drawn. */
  async function openGradebook() {
    await openPage(teacher, gradebookPage(), ".sl-exam-sheet");
  }

  /** The column's date field in its open dialog: its value and what its text field shows. */
  const columnDate = () =>
    teacher.page.$eval("dialog[open] sl-date-input", (field) => ({
      value: field.value,
      shown: field.querySelector(".sl-date-input-text").value,
    }));

  /** The column's header in the sheet: its lines of text and its tooltip. */
  const columnHeader = () =>
    teacher.page.$eval(`th[data-column="${column.id}"]`, (th) => ({
      lines: [...th.querySelectorAll(".sl-exam-column-day, .sl-exam-column-max")].map((line) => line.textContent),
      title: th.title,
    }));

  /** Opens the column's dialog from its header. */
  async function openColumnDialog() {
    await click(teacher.page, `th[data-column="${column.id}"] button.sl-exam-column-edit`);
    await teacher.page.waitForSelector("dialog[open] sl-date-input", { timeout: 5000 });
  }

  /** Focuses the text field at `selector` with its whole text selected, so typing replaces it. */
  async function replaceText(selector) {
    await teacher.page.$eval(selector, (input) => {
      input.focus();
      input.select();
    });
  }

  /** Waits until `condition()` holds, polling for up to ten seconds. */
  async function waitFor(condition, what) {
    const until = Date.now() + 10000;
    while (!(await condition())) {
      if (Date.now() > until) assert.fail(`timed out: ${what}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  const storedDate = () => {
    const { db } = openDatabase(run.databasePath);
    try {
      return db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(column.id).held_on;
    } finally {
      db.close();
    }
  };

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    for (const session of [student, teacher]) await reauthenticate(session).catch(() => {});
    await setPreferences(student, {});
    await setPreferences(teacher, {});
    ({ course, questions } = await examFixture(teacher));
    assert.equal(course.language, "de", "the GB course is German, so a student's English is not the course's");
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, {
      method: "POST",
      body: { kind: "test", name: "Language check", date: "2026-10-20", maxPoints: 10 },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    // Released, so its header shows the date and maximum alone (column-grade-release).
    const released = await fetchAs(teacher, `/exam/api/assessments/${created.json.id}/release`, { method: "PUT" });
    assert.equal(released.status, 200, JSON.stringify(released.json));
    column = released.json;
  });

  after(async () => {
    await setPreferences(teacher, {}).catch(() => {});
    await setPreferences(student, {}).catch(() => {});
    await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "DELETE" }).catch(() => {});
  });

  test("a teacher with German sees German in the menu, the sidebar, the bar and the gradebook", async () => {
    await setPreferences(teacher, { lang: "de" });
    await openGradebook();
    const shown = await teacher.page.evaluate(() => ({
      lang: document.documentElement.lang,
      site: document.querySelector(".sidebar-title-dirlist b")?.textContent.trim(),
      search: document.querySelector(".sidebar-title-search b")?.textContent.trim(),
      choices: [...document.querySelectorAll(".sl-menu-choice-label")].map((label) => label.textContent.trim()),
      pressed: [...document.querySelectorAll(".sl-menu-choice [aria-pressed='true']")].map((button) => button.textContent.trim()),
      pool: document.querySelector(".sl-exam-bar-page[data-page='pool']")?.textContent.trim(),
      tests: document.querySelector(".sl-exam-bar-page[data-page='tests']")?.textContent.trim(),
      categories: [...document.querySelectorAll(".sl-exam-sheet .sl-exam-category")].map((cell) => cell.textContent.trim()),
    }));
    assert.equal(shown.lang, "de", "the page declares German as its language");
    assert.equal(shown.site, text("de", "app.sidebar.site"));
    assert.equal(shown.search, text("de", "app.sidebar.search"));
    assert.deepEqual(shown.choices, [text("de", "app.menu.language"), text("de", "app.menu.format")]);
    assert.deepEqual(shown.pressed, ["Deutsch", "20.10.2026"], "the menu marks the language and the format in effect");
    assert.equal(shown.pool, text("de", "exam.bar.pool"));
    assert.deepEqual([shown.pool, shown.tests], ["Fragen", "Prüfungen"], "the bar's tabs name questions and exams, not only online tests (planning-names-and-tabs)");
    assert.ok(
      shown.categories.some((cell) => cell.startsWith(text("de", "exam.categories.onlineTests"))),
      `the sheet's categories are German: ${shown.categories.join(" | ")}`
    );
  });

  test("English with de-AT gives English labels and 20.10.2026, en-GB gives 20/10/2026", async () => {
    await setPreferences(teacher, { lang: "en", loc: "de-AT" });
    await openGradebook();
    assert.equal(await teacher.page.evaluate(() => document.documentElement.lang), "en");
    assert.equal(await teacher.page.$eval(".sl-exam-bar-page[data-page='pool']", (a) => a.textContent.trim()), "Questions");
    assert.equal(await teacher.page.$eval(".sl-exam-bar-page[data-page='tests']", (a) => a.textContent.trim()), "Exams");
    assert.deepEqual(await columnHeader(), { lines: ["20.10.", "/10"], title: "Language check\n20.10.2026\nout of 10 points" });
    await openColumnDialog();
    assert.deepEqual(await columnDate(), { value: "2026-10-20", shown: "20.10.2026" });

    await setPreferences(teacher, { loc: "en-GB" });
    await openGradebook();
    assert.deepEqual(await columnHeader(), { lines: ["20/10", "/10"], title: "Language check\n20/10/2026\nout of 10 points" });
    await openColumnDialog();
    assert.deepEqual(await columnDate(), { value: "2026-10-20", shown: "20/10/2026" });
    assert.deepEqual(
      await teacher.page.$$eval(".sl-menu-choice [aria-pressed='true']", (buttons) => buttons.map((button) => button.textContent.trim())),
      ["English", "20/10/2026"]
    );
  });

  test("a date is entered by typing, by the keyboard in the calendar, and an unreadable one is refused at the field", async () => {
    await setPreferences(teacher, { lang: "en", loc: "de-AT" });
    await openGradebook();
    await openColumnDialog();
    const field = "dialog[open] sl-date-input";
    const typed = `${field} .sl-date-input-text`;

    await replaceText(typed);
    await teacher.page.keyboard.type("21.10.2026");
    await teacher.page.keyboard.press("Tab");
    await waitFor(() => storedDate() === "2026-10-21", "the typed date is saved");
    await waitFor(async () => (await columnDate().catch(() => null))?.shown === "21.10.2026", "the dialog shows the saved date");

    await teacher.page.focus(`${field} .sl-date-input-toggle`);
    await teacher.page.keyboard.press("Enter");
    await teacher.page.waitForSelector(`${field} .sl-date-input-popup:not([hidden]) [role=grid]`, { timeout: 5000 });
    assert.equal(
      await teacher.page.evaluate(() => document.activeElement?.dataset.day),
      "2026-10-21",
      "the calendar opens on the field's date, with the focus on it"
    );
    await teacher.page.keyboard.press("ArrowRight");
    await teacher.page.keyboard.press("ArrowDown");
    assert.equal(await teacher.page.evaluate(() => document.activeElement?.dataset.day), "2026-10-29", "a day right, a week down");
    await teacher.page.keyboard.press("Enter");
    await waitFor(() => storedDate() === "2026-10-29", "Enter takes the focused day and it is saved");
    await waitFor(async () => (await columnDate().catch(() => null))?.shown === "29.10.2026", "the dialog shows the picked date");

    await replaceText(typed);
    await teacher.page.keyboard.type("32.10.2026");
    await teacher.page.keyboard.press("Tab");
    const refused = await teacher.page.$eval(field, (element) => ({
      invalid: element.classList.contains("is-invalid"),
      message: element.querySelector(".sl-date-input-message").textContent,
      ariaInvalid: element.querySelector(".sl-date-input-text").getAttribute("aria-invalid"),
    }));
    assert.equal(refused.invalid, true);
    assert.equal(refused.ariaInvalid, "true");
    assert.match(refused.message, /20\.10\.2026/, "the reason beside the field shows the format");
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(storedDate(), "2026-10-29", "nothing is saved");

    // Closing the dialog after a save draws the sheet anew, with the saved date.
    await click(teacher.page, "dialog[open] .sl-exam-column-close");
    await waitFor(async () => (await columnHeader().catch(() => null))?.lines[0] === "29.10.", "the header shows the saved date");

    // Back to the column's own date, for anything after this.
    await fetchAs(teacher, `/exam/api/assessments/${column.id}`, { method: "PUT", body: { date: "2026-10-20" } });
  });

  test("a student with English writes a German course's test: German content, English controls", async () => {
    await setPreferences(student, { lang: "en" });
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, {
      method: "POST",
      body: { name: "Language: student", questionIds: questions.slice(0, 2).map((q) => q.id) },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const sitting = await fetchAs(teacher, `/exam/api/tests/${created.json.id}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    // A running attempt left by an earlier check would be resumed in place of
    // the list, so it is submitted first.
    for (const open of (await fetchAs(student, "/exam/api/my/tests")).json.tests) {
      if (open.attempt) await fetchAs(student, `/exam/api/attempts/${open.attempt.attemptId}/submit`, { method: "POST" });
    }
    const page = student.page;
    await openPage(page, `/exam/my`, `.sl-exam-attempt-open[data-test="${created.json.id}"] button`);
    await click(page, `.sl-exam-attempt-open[data-test="${created.json.id}"] button`);
    await page.waitForSelector(".sl-exam-attempt-question", { timeout: 20000 });
    const shown = await page.evaluate(() => ({
      lang: document.documentElement.lang,
      content: [...document.querySelectorAll(".sl-exam-attempt-content")].map((element) => element.getAttribute("lang")),
      submit: document.querySelector(".sl-exam-attempt-submit")?.textContent.trim(),
    }));
    assert.equal(shown.lang, "en", "the page is the student's English");
    assert.ok(shown.content.length > 0 && shown.content.every((lang) => lang === "de"), `the questions are the course's German: ${shown.content}`);
    assert.equal(shown.submit, text("en", "exam.attempt.submit"), "the controls are English");
    const attempt = (await fetchAs(student, `/exam/api/tests/${created.json.id}/attempt`, { method: "POST" })).json.attempt;
    await fetchAs(student, `/exam/api/attempts/${attempt}/submit`, { method: "POST" });
  });

  test("the bar and the gradebook's heading name the gradebook and the whole year alike, in English and in German", async () => {
    for (const lang of ["en", "de"]) {
      await setPreferences(teacher, { lang });
      await openPage(teacher.page, `/exam/courses/${course.id}/gradebook?semester=ss`, ".sl-exam-sheet");
      const shown = await teacher.page.evaluate(() => ({
        tab: document.querySelector('.sl-exam-bar .sl-exam-bar-page[data-page="gradebook"]').textContent.trim(),
        crumb: document.querySelector('.sl-exam-bar .sl-exam-bar-crumb[data-position="semester"]').textContent.trim(),
        heading: document.querySelector("#markdown-content h1").textContent.trim(),
      }));
      assert.equal(shown.tab, text(lang, "exam.pages.gradebook"), `${lang}: the bar's tab names the gradebook as its page does`);
      assert.equal(shown.crumb, text(lang, "exam.bar.wholeYear"), `${lang}: the bar chooses the whole year`);
      assert.equal(shown.heading, shown.tab, `${lang}: the heading names the page only`);
    }
  });

  test("an English test head names a German course's language as German", async () => {
    await setPreferences(teacher, { lang: "en" });
    const created = (await fetchAs(teacher, `/exam/api/courses/${course.id}/tests`, { method: "POST", body: { name: "Language: head", questionIds: questions.slice(0, 1).map((q) => q.id) } })).json;
    try {
      await openPage(teacher.page, `/exam/tests/${created.id}`, ".sl-exam-test-head");
      const head = await teacher.page.$eval(".sl-exam-test-head", (p) => p.textContent);
      assert.ok(head.includes(` · ${text("en", "exam.classes.languageGerman")} · `), `the head says German: ${head}`);
      assert.ok(!head.includes("Deutsch"), "and not Deutsch");
    } finally {
      await fetchAs(teacher, `/exam/api/tests/${created.id}`, { method: "DELETE" });
    }
  });

  test("in German at the legibility viewport, the module bar and the gradebook's headings fit", async () => {
    await setPreferences(teacher, { lang: "de" });
    const before = teacher.page.viewport();
    await teacher.page.setViewport({ width: 390, height: 844 });
    try {
      await openGradebook();
      const overflow = await teacher.page.evaluate(() => {
        const over = (element) => element.scrollWidth > element.clientWidth + 1;
        return {
          page: document.documentElement.scrollWidth > window.innerWidth + 1,
          bar: [...document.querySelectorAll(".sl-exam-bar, .sl-exam-bar-position, .sl-exam-bar-page")].filter(over).map((el) => el.textContent.trim().slice(0, 40)),
          heads: [...document.querySelectorAll(".sl-exam-sheet thead th")].filter(over).map((el) => el.textContent.trim().slice(0, 40)),
        };
      });
      assert.deepEqual(overflow, { page: false, bar: [], heads: [] }, "nothing of the German bar or sheet heading runs out of its box");
    } finally {
      await teacher.page.setViewport(before ?? { width: 1280, height: 800 });
    }
  });
});

describe("the year change", () => {
  let teacher;
  let admin;
  let past;
  let pastClass;
  let pastCourse;
  let column;
  let noted;
  let notedSitting;
  // Usernames the directory does not know, so the checks need no directory:
  // one moves up to the next year, one leaves after the past year.
  const stays = "yc-stays";
  const leaves = "yc-leaves";

  before(async () => {
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    await setPreferences(teacher, {});
    const { questions } = await examFixture(teacher);
    // A year long over, with a class, a course and a column with results.
    past = (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2020/21", startsOn: "2020-09-07", summerStartsOn: "2021-02-15", endsOn: "2021-07-02" } })).json;
    pastClass = (await createClassFor(teacher, past.id, { name: "3YCHIF", students: [stays, leaves] })).json;
    pastCourse = (await fetchAs(teacher, `/exam/api/classes/${pastClass.id}/courses`, { method: "POST", body: { subject: "WMC", language: "en", winterShare: 40 } })).json;
    column = (await fetchAs(teacher, `/exam/api/courses/${pastCourse.id}/assessments`, { method: "POST", body: { kind: "test", name: "Final", date: "2021-05-03", maxPoints: 20 } })).json;
    for (const [username, points] of [[stays, 15], [leaves, 9]]) {
      const entered = await fetchAs(teacher, `/exam/api/assessments/${column.id}/results/${username}`, { method: "PUT", body: { points } });
      assert.equal(entered.status, 200, JSON.stringify(entered.json));
    }
    // An online test with a sitting, and a teacher's note on each of the two in its live view.
    noted = (await fetchAs(teacher, `/exam/api/courses/${pastCourse.id}/tests`, { method: "POST", body: { name: "Noted", questionIds: questions.map((q) => q.id) } })).json;
    notedSitting = (
      await fetchAs(teacher, `/exam/api/tests/${noted.id}/sittings`, {
        method: "POST",
        body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
      })
    ).json;
    for (const username of [stays, leaves]) {
      const written = await fetchAs(teacher, `/exam/api/tests/${noted.id}/teacher-notes/${username}`, { method: "PUT", body: { text: `Note on ${username}` } });
      assert.equal(written.status, 200, JSON.stringify(written.json));
    }
  });

  test("a year whose end date has not passed, and the current year, are not closed", async () => {
    const future = (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2030/31", startsOn: "2030-09-02", summerStartsOn: "2031-02-10", endsOn: "2031-07-04" } })).json;
    try {
      const early = await fetchAs(admin, `/exam/api/years/${future.id}/close`, { method: "POST" });
      assert.equal(early.status, 409);
      assert.match(early.json.error, /ends on/);
    } finally {
      await fetchAs(teacher, `/exam/api/years/${future.id}`, { method: "DELETE" });
    }
    const current = (await fetchAs(teacher, "/exam/api/years")).json.current;
    assert.equal((await fetchAs(admin, `/exam/api/years/${current.id}/close`, { method: "POST" })).status, 409);
  });

  test("a teacher who is no admin is shown no close control, and the close route refuses them with 403", async () => {
    await openPage(teacher.page, `/exam/?year=${past.id}`, "sl-exam-classes-home .sl-exam");
    assert.equal(await teacher.page.$(".sl-exam-year-close-button"), null, "no close control");
    assert.equal((await fetchAs(teacher, `/exam/api/years/${past.id}/close`, { method: "POST" })).status, 403);
    assert.equal((await fetchAs(teacher, "/exam/api/years")).json.years.find((year) => year.id === past.id).closed, false, "the year stays open");
  });

  test("an admin closes a past year on its overview in a dialog", async () => {
    const page = admin.page;
    await openPage(page, `/exam/?year=${past.id}`, ".sl-exam-year-close-button");
    const years = async () => (await fetchAs(teacher, "/exam/api/years")).json.years.find((year) => year.id === past.id);
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded" }),
      confirmInDialog(page, ".sl-exam-year-close-button", { between: async () => assert.equal((await years()).closed, false, "opening the dialog closes nothing") }),
    ]);
    await page.waitForSelector(".sl-exam-closed-note", { visible: true, timeout: 20000 });
    assert.equal((await years()).closed, true);
    assert.equal(await page.$(".sl-exam-year-close-button"), null, "a closed year offers no closing");
  });

  test("a closed year refuses an entry, a column, a course and a roster change with 409", async () => {
    const refusals = [
      ["PUT", `/exam/api/assessments/${column.id}/results/${stays}`, { points: 20 }],
      ["POST", `/exam/api/courses/${pastCourse.id}/assessments`, { kind: "test", name: "Late", date: "2021-06-01" }],
      ["POST", `/exam/api/classes/${pastClass.id}/courses`, { subject: "NVS" }],
      ["PUT", `/exam/api/courses/${pastCourse.id}`, { winterShare: 50 }],
      ["POST", `/exam/api/classes/${pastClass.id}/roster`, { username: "yc-late" }],
      ["DELETE", `/exam/api/classes/${pastClass.id}/roster/${stays}`],
      ["PUT", `/exam/api/years/${past.id}`, { name: "2019/20" }],
    ];
    for (const [method, address, body] of refusals) {
      const answer = await fetchAs(teacher, address, { method, body });
      assert.equal(answer.status, 409, `${method} ${address}: ${JSON.stringify(answer.json)}`);
      assert.match(answer.json.error, /closed/, `${method} ${address} says why`);
    }
    const sheet = (await fetchAs(teacher, `/exam/api/courses/${pastCourse.id}/gradebook?semester=ss`)).json;
    assert.deepEqual(
      sheet.students.map((row) => [row.username, row.results[column.id]?.points]).sort(),
      [[leaves, 9], [stays, 15]],
      "every result is as it was"
    );
  });

  test("a closed year's live view shows the teacher notes with their fields disabled, and refuses a write to one", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/sittings/${notedSitting.id}/live`, "#markdown-content");
    // The mark still opens the note, to read it; its field is disabled.
    const field = await openLiveNote(page, stays);
    assert.deepEqual(await page.$eval(field, (el) => [el.value, el.disabled]), [`Note on ${stays}`, true]);
    for (const text of ["changed", " "]) {
      const refused = await fetchAs(teacher, `/exam/api/tests/${noted.id}/teacher-notes/${stays}`, { method: "PUT", body: { text } });
      assert.equal(refused.status, 409, JSON.stringify(refused.json));
      assert.match(refused.json.error, /closed/);
    }
    const shown = (await fetchAs(teacher, `/exam/api/sittings/${notedSitting.id}/live`)).json.participants.find((p) => p.username === stays);
    assert.equal(shown.teacherNote, `Note on ${stays}`, "nothing was written");
  });

  test("a closed year's test page offers Preview, Solution, Evaluation and Copy, and nothing that changes the test", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/tests/${noted.id}`, ".sl-exam-test-actions");
    const actions = await page.$$eval(".sl-exam-test-actions > *", (elements) =>
      elements.filter((el) => el.offsetParent !== null).map((el) => [...el.classList].find((name) => /^sl-exam-(test-(preview|solution|add|evaluation)|menu-holder)$/.test(name)) ?? el.className)
    );
    assert.deepEqual(actions, ["sl-exam-test-preview", "sl-exam-test-solution", "sl-exam-test-evaluation", "sl-exam-menu-holder"]);
    const offers = {};
    for (const item of ["rename", "copy", "discard", "delete"]) offers[item] = await testMenuOffers(page, item);
    assert.deepEqual(offers, { rename: false, copy: true, discard: false, delete: false }, "the menu holds only Copy");
  });

  test("a closed year's sheet and class are shown read-only, with a note", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/courses/${pastCourse.id}/gradebook?semester=ss`, ".sl-exam-sheet");
    const sheet = await page.evaluate(() => ({
      note: document.querySelector(".sl-exam-closed-note")?.textContent ?? "",
      fields: document.querySelectorAll(".sl-exam-sheet input.sl-exam-cell").length,
      adds: document.querySelectorAll(".sl-exam-sheet .sl-exam-add").length,
      enabled: [...document.querySelectorAll("sl-exam-gradebook button, sl-exam-gradebook input, sl-exam-gradebook select")].filter((control) => !control.disabled && !control.closest("[data-sl-reads]")).length,
      results: [...document.querySelectorAll(".sl-exam-sheet tbody td")].map((cell) => cell.textContent.trim()),
    }));
    assert.match(sheet.note, /2020\/21/);
    assert.deepEqual([sheet.fields, sheet.adds, sheet.enabled], [0, 0, 0], "no field, no +, no enabled control");
    assert.ok(sheet.results.some((text) => /\b2\b/.test(text)), `the results are shown: ${sheet.results}`);
    // A test in points shows its grade, the points on hover (gradebook-points-column-grade D5).
    const final = await page.$$eval(`.sl-exam-sheet td[data-column="${column.id}"]`, (cells) => cells.map((cell) => [cell.textContent.trim(), cell.title]));
    assert.ok(
      final.some(([grade, title]) => grade === "2" && /^15\/20 · 75\s?%$/.test(title)),
      `15/20 shows as the grade 2 with its points on hover: ${JSON.stringify(final)}`
    );
    // The grade cell's popover shows the texts without a field; the release notice lists without a button.
    const popover = await openGradeCell(page, stays);
    const shown = await page.$eval(popover, (element) => ({
      fields: element.querySelectorAll("select, textarea, input").length,
      text: element.textContent,
    }));
    assert.equal(shown.fields, 0, `the popover holds no field: ${shown.text}`);
    await closeGradeCell(page, stays);
    await openReleaseList(page);
    const list = await page.$$eval(".sl-exam-release-notice", (lines) => lines.map((line) => ({ column: line.dataset.column, buttons: line.querySelectorAll("button").length })));
    assert.deepEqual(list, [{ column: String(column.id), buttons: 0 }], "the unreleased test is listed, without a release button");

    await openPage(page, `/exam/classes/${pastClass.id}`, "sl-exam-class .sl-exam-closed-note");
    const enabled = await page.$$eval("sl-exam-class button, sl-exam-class input", (controls) => controls.filter((control) => !control.disabled).length);
    assert.equal(enabled, 0, "every control of the class page is disabled");
  });

  test("the next year offers the class one level up with last year's roster ticked", async () => {
    const next = (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2021/22", startsOn: "2021-09-06", summerStartsOn: "2022-02-14", endsOn: "2022-07-01" } })).json;
    // Starting the next year creates classes: an admin's (class-bound-teachers, task 3.3).
    assert.equal((await fetchAs(teacher, `/exam/api/years/${next.id}/next-classes`)).status, 403, "a teacher is offered no year change");
    const admin = await sharedSession("admin");
    const proposal = (await fetchAs(admin, `/exam/api/years/${next.id}/next-classes`)).json;
    assert.equal(proposal.previous.id, past.id);
    const offered = proposal.classes.find((entry) => entry.from.id === pastClass.id);
    assert.equal(offered.name, "4ychif");
    assert.deepEqual(offered.people.filter((person) => person.lastYear).map((person) => person.username).sort(), [leaves, stays]);
    const teacherName = teacher.username.toLowerCase();
    assert.deepEqual(offered.teachers.filter((entry) => entry.lastYear).map((entry) => entry.username), [teacherName], "last year's teacher is offered ticked");

    const page = admin.page;
    await openPage(page, `/exam/?year=${next.id}`, "#markdown-content");
    const section = `.sl-exam-next-class[data-from="3ychif"]`;
    await page.waitForSelector(section, { timeout: 20000 });
    const shown = await page.$$eval(`${section} .sl-exam-next-last input`, (boxes) => boxes.map((box) => [box.value, box.checked]));
    assert.deepEqual(shown.sort(), [[leaves, true], [stays, true]], "last year's roster is ticked");
    const teachersShown = await page.$$eval(`${section} .sl-exam-next-last-teachers input`, (boxes) => boxes.map((box) => [box.value, box.checked]));
    assert.deepEqual(teachersShown, [[teacherName, true]], "and last year's teacher beside it");
    // The leaver is unticked; WMC is ticked for copying.
    await click(page, `${section} input[value="${leaves}"]`);
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, `${section} .sl-exam-next-create`)]);
    const classId = Number(new URL(page.url()).pathname.split("/").pop());
    const created = (await fetchAs(teacher, `/exam/api/classes/${classId}`)).json;
    assert.deepEqual(created.teachers.map((entry) => entry.username), [teacherName], "the confirmed teacher is entered and sees the new class");
    assert.equal(created.name, "4ychif");
    assert.equal(created.year.id, next.id);
    assert.deepEqual(created.roster.map((entry) => entry.username), [stays], "only the ticked one is on the roster");
    assert.deepEqual(created.courses.map((course) => [course.subject, course.language, course.winterShare]), [["WMC", "en", 40]]);
    const copied = (await fetchAs(teacher, `/exam/api/courses/${created.courses[0].id}/gradebook?semester=ws`)).json;
    assert.equal(copied.columns.length, 0, "the copy has no column");
  });

  test("the leavers' records are removed only after the confirmation, and only those reported", async () => {
    // Who is on a roster of the current year has not left, however old their records.
    const current = (await fetchAs(teacher, "/exam/api/years")).json.current;
    const kept = await createClassFor(teacher, current.id, { name: "9YCHIF", students: [stays] });
    assert.equal(kept.status, 200, JSON.stringify(kept.json));
    const report = (await fetchAs(teacher, "/exam/api/retention")).json;
    assert.equal(report.years, 2);
    assert.ok(report.students >= 1 && report.records.results >= 1 && report.records.rosterEntries >= 1, JSON.stringify(report));
    assert.ok(report.records.teacherNotes >= 1, `the leaver's teacher note is counted as a kind of its own: ${JSON.stringify(report)}`);

    const changed = await fetchAs(teacher, "/exam/api/retention/purge", { method: "POST", body: { expected: { ...report, students: report.students + 1 } } });
    assert.equal(changed.status, 409, "counts other than the report's are refused");
    assert.deepEqual((await fetchAs(teacher, "/exam/api/retention")).json, report, "and nothing was removed");

    const page = teacher.page;
    // The school year's administration is folded on the current year (exam-home): opened first.
    await openPage(page, `/exam/`, "details.sl-exam-home-admin > summary");
    if (!(await page.$eval("details.sl-exam-home-admin", (details) => details.open))) await click(page, "details.sl-exam-home-admin > summary");
    await page.waitForSelector(".sl-exam-retention-remove", { visible: true, timeout: 10000 });
    const listed = await page.$eval(".sl-exam-retention", (section) => section.textContent);
    assert.ok(!listed.includes(leaves), "the report names nobody");
    assert.match(listed, new RegExp(`${report.records.teacherNotes} teacher notes? from (a )?live views?`), "the teacher notes on a line of their own");
    await confirmInDialog(page, ".sl-exam-retention-remove", {
      between: async (said) => {
        assert.ok(!said.title.includes(leaves), "the dialog names nobody either");
        assert.deepEqual((await fetchAs(teacher, "/exam/api/retention")).json, report, "opening the dialog removes nothing");
      },
    });
    await page.waitForSelector(".sl-exam-retention-done", { timeout: 20000 });

    assert.equal((await fetchAs(teacher, "/exam/api/retention")).json.students, 0);
    const roster = (await fetchAs(teacher, `/exam/api/classes/${pastClass.id}`)).json.roster.map((entry) => entry.username);
    assert.deepEqual(roster, [stays], "the leaver is gone from the closed year, the one who moved up is not");
    const notes = (await fetchAs(teacher, `/exam/api/sittings/${notedSitting.id}/live`)).json.participants.map((p) => [p.username, p.teacherNote]);
    assert.deepEqual(notes, [[stays, `Note on ${stays}`]], "the leaver's teacher note went with them, the other one stays");
    const sheet = (await fetchAs(teacher, `/exam/api/courses/${pastCourse.id}/gradebook?semester=ss`)).json;
    assert.deepEqual(sheet.students.map((row) => [row.username, row.results[column.id]?.points]), [[stays, 15]], "the column keeps the other result");
    assert.match(applicationOutput(), /Removed the records of \d+ student\(s\) who left: \d+ result/, "the log records counts");
    assert.ok(!applicationOutput().includes(leaves), "and no name");
  });
});

// Finding a teacher by typing parts of the name (`class-teachers`,
// teacher-search-and-class-switch): the matching rule in the page, the class
// page's matches, and a new class's checklist. The demo realm's teachers are
// whoever it holds, so the checks type pieces of a teacher they read from it.
describe("finding a teacher by name", () => {
  let admin;
  let year;
  let teachers;
  const made = [];

  /** The directory's teachers once it holds them, as the admin's picker gets them. */
  async function directoryTeachers() {
    const deadline = Date.now() + 90000;
    for (;;) {
      const answer = await fetchAs(admin, "/exam/api/directory/teachers");
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
      if (answer.json.ready) return answer.json.teachers;
      assert.ok(Date.now() < deadline, "the directory should be loaded within 90 s");
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  /** Pieces of `person`'s name to type, given name first: `franz gru` for `Gruber-Leitner Franz`. */
  function piecesOf(person) {
    const pieces = [person.givenName, person.familyName].filter(Boolean).map((name) => name.slice(0, 3));
    return pieces.length ? pieces.join(" ") : person.username;
  }

  /** The usernames of the rows the filter shows in `list`. */
  function shown(page, list) {
    return page.evaluate((list) => [...document.querySelectorAll(`${list} li`)].filter((item) => !item.hidden).map((item) => item.dataset.username ?? item.querySelector("input")?.value), list);
  }

  /** Types `text` into the filter field `field`, after emptying it. */
  async function typeInto(page, field, text) {
    await page.$eval(field, (input) => {
      input.value = "";
      input.dispatchEvent(new Event("input"));
    });
    await page.type(field, text);
  }

  before(async () => {
    admin = await sharedSession("admin");
    await setPreferences(admin, {});
    ({ year } = await examFixture(await sharedSession("teacher")));
    teachers = await directoryTeachers();
    assert.ok(teachers.length >= 2, "the demo realm holds two teachers or more");
  });

  after(async () => {
    for (const klass of made) await deleteClassAsAdmin(klass.id);
  });

  test("the matching rule: every piece in the name or username, in any order, case and accents aside", async () => {
    // A named year's overview: the start page could lead on to a single class while the check runs.
    await openPage(admin.page, `/exam/?year=${year.id}`, ".sl-exam-bar");
    const answers = await admin.page.evaluate(async () => {
      const { matchesPerson } = await import("/exam/assets/classes.js");
      const franz = { familyName: "Gruber-Leitner", givenName: "Franz", username: "fgruberl" };
      const anna = { familyName: "Gruber", givenName: "Anna", username: "agruber" };
      const eva = { familyName: "Holler", givenName: "Eva", username: "eholler" };
      const marlene = { familyName: "Höller", givenName: "Marlene", username: "mhoeller" };
      return {
        "gru lei": [matchesPerson(franz, "gru lei"), matchesPerson(anna, "gru lei")],
        "franz gru": matchesPerson(franz, "franz gru"),
        "HÖLL": [matchesPerson(eva, "HÖLL"), matchesPerson(marlene, "holl")],
        "username": matchesPerson(anna, "AGRU"),
        "empty": matchesPerson(anna, "   "),
        "xyz": [franz, anna, eva].some((person) => matchesPerson(person, "xyz")),
        "username only": matchesPerson({ username: "tdent" }, "den"),
      };
    });
    assert.deepEqual(answers, {
      "gru lei": [true, false],
      "franz gru": true,
      "HÖLL": [true, true],
      "username": true,
      "empty": true,
      "xyz": false,
      "username only": true,
    });
  });

  test("an admin types pieces of a name on the class page, enters the match, and it is listed and no longer offered", async () => {
    const klass = (await fetchAs(admin, `/exam/api/years/${year.id}/classes`, { method: "POST", body: { name: "9XTF", students: [] } })).json;
    assert.ok(klass?.id, "the class exists");
    made.push(klass);
    const wanted = teachers.find((person) => person.givenName && person.familyName) ?? teachers[0];
    const page = admin.page;
    // An admin's way to enter teachers is folded until opened (exam-breadcrumb-and-start-page D11).
    await openPage(page, `/exam/classes/${klass.id}`, "sl-exam-class .sl-exam-class-teachers > summary");
    assert.equal(await page.$eval(".sl-exam-teacher-filter", (input) => input.checkVisibility()), false, "folded at first");
    await click(page, ".sl-exam-class-teachers > summary");
    await page.waitForSelector(".sl-exam-teacher-filter", { visible: true, timeout: 5000 });
    assert.deepEqual(await shown(page, ".sl-exam-teacher-matches"), [], "nothing is offered before typing");

    await typeInto(page, ".sl-exam-teacher-filter", piecesOf(wanted));
    const matches = await shown(page, ".sl-exam-teacher-matches");
    assert.ok(matches.includes(wanted.username), `${piecesOf(wanted)} finds ${wanted.username}, among ${matches.join(", ")}`);
    assert.ok(matches.every((username) => teachers.some((person) => person.username === username)), "only the directory's teachers are offered");

    await typeInto(page, ".sl-exam-teacher-filter", "zzqxj");
    await page.waitForSelector(".sl-exam-teacher-none:not([hidden])", { visible: true, timeout: 5000 });
    assert.deepEqual(await shown(page, ".sl-exam-teacher-matches"), [], "nobody matches, and the page says so");

    await typeInto(page, ".sl-exam-teacher-filter", piecesOf(wanted));
    await click(page, `.sl-exam-teacher-matches li[data-username="${wanted.username}"] .sl-exam-teacher-add`);
    await page.waitForSelector(`.sl-exam-teacher-list li[data-username="${wanted.username}"]`, { timeout: 20000 });
    assert.deepEqual((await fetchAs(admin, `/exam/api/classes/${klass.id}`)).json.teachers.map((entry) => entry.username), [wanted.username], "the teacher is entered");
    assert.equal(await page.$eval(".sl-exam-teacher-filter", (input) => input.value), piecesOf(wanted), "what was typed stays after entering");
    assert.ok(!(await shown(page, ".sl-exam-teacher-matches")).includes(wanted.username), "the entered teacher is no longer offered");
    assert.equal(await page.$(`.sl-exam-teacher-matches li[data-username="${wanted.username}"]`), null);
  });

  test("a teacher ticked for a new class and then hidden by the filter is entered on create", async () => {
    const ticked = teachers[0];
    const other = teachers.find((person) => person !== ticked && !matchesHere(ticked, person.username));
    assert.ok(other, `a teacher whose username does not find ${ticked.username}`);
    const page = admin.page;
    await openPage(page, `/exam/?year=${year.id}`, '.sl-exam-bar .sl-exam-bar-crumb[data-position="class"]');
    await createInBar(page, "class");
    await page.waitForSelector("dialog[open] .sl-exam-class-new-teachers", { timeout: 20000 });
    await page.type("dialog[open] input[name=name]", "9XTN");
    await click(page, `dialog[open] .sl-exam-class-new-teachers input[value="${ticked.username}"]`);
    await typeInto(page, "dialog[open] .sl-exam-teacher-filter", other.username);
    assert.ok(!(await shown(page, "dialog[open] .sl-exam-class-new-teachers")).includes(ticked.username), `typing ${other.username} hides ${ticked.username}`);
    assert.ok((await shown(page, "dialog[open] .sl-exam-class-new-teachers")).includes(other.username));
    assert.equal(await page.$eval(`dialog[open] .sl-exam-class-new-teachers input[value="${ticked.username}"]`, (box) => box.checked), true, "the hidden teacher stays ticked");

    await typeInto(page, "dialog[open] .sl-exam-teacher-filter", "zzqxj");
    await page.waitForSelector("dialog[open] .sl-exam-teacher-none:not([hidden])", { visible: true, timeout: 5000 });
    assert.deepEqual(await page.$$eval("dialog[open] .sl-exam-class-new-teachers input:checked", (boxes) => boxes.map((box) => box.value)), [ticked.username], "nobody is ticked or unticked by the filter");
    await typeInto(page, "dialog[open] .sl-exam-teacher-filter", other.username);

    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, "dialog[open] .sl-exam-primary")]);
    const id = new URL(page.url()).pathname.split("/").pop();
    const created = (await fetchAs(admin, `/exam/api/classes/${id}`)).json;
    made.push(created);
    assert.equal(created.name, "9xtn");
    assert.deepEqual(created.teachers.map((entry) => entry.username), [ticked.username], "the ticked teacher hidden by the filter is entered");
  });

  test("the new class dialog keeps Create and Cancel in a low window while a long class and the teachers scroll", async () => {
    // The demo realm's classes are small, so the student list is filled to 40 by
    // username, as a long directory class would fill it; the teachers follow below.
    const page = admin.page;
    const viewport = page.viewport();
    await page.setViewport({ width: 1280, height: 600 });
    try {
      await openPage(page, `/exam/?year=${year.id}`, '.sl-exam-bar .sl-exam-bar-crumb[data-position="class"]');
      await createInBar(page, "class");
      await page.waitForSelector("dialog[open] .sl-exam-class-new-teachers", { timeout: 20000 });
      await page.type("dialog[open] input[name=name]", "9XLONG");
      await page.$eval("dialog[open]", (dialog) => {
        const add = [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Add by username");
        const field = add.parentElement.querySelector("input");
        for (let i = 1; i <= 40; i++) {
          field.value = `long-student-${String(i).padStart(2, "0")}`;
          add.click();
        }
      });
      assert.equal(await page.$$eval("dialog[open] .sl-exam-checklist-long:not(.sl-exam-class-new-teachers) li", (items) => items.length), 40, "40 students are listed");
      const seen = await page.$eval("dialog[open]", (dialog) => {
        const inside = (selector) => {
          const rect = dialog.querySelector(selector).getBoundingClientRect();
          return rect.top >= 0 && rect.bottom <= window.innerHeight && rect.height > 0;
        };
        const body = dialog.querySelector(".sl-exam-dialog-body");
        return {
          taller: body.scrollHeight > body.clientHeight,
          fits: dialog.getBoundingClientRect().bottom <= window.innerHeight,
          create: inside(".sl-exam-dialog-actions .sl-exam-primary"),
          cancel: inside(".sl-exam-dialog-actions .sl-exam-dialog-cancel"),
        };
      });
      assert.deepEqual(seen, { taller: true, fits: true, create: true, cancel: true }, "the body overflows, yet the dialog fits and both buttons are in the window");
      const last = await page.$eval("dialog[open]", (dialog) => {
        const body = dialog.querySelector(".sl-exam-dialog-body");
        body.scrollTop = body.scrollHeight;
        const item = dialog.querySelector(".sl-exam-class-new-teachers li:last-child");
        item.scrollIntoView({ block: "nearest" });
        const rect = item.getBoundingClientRect();
        const room = body.getBoundingClientRect();
        return rect.top >= room.top && rect.bottom <= room.bottom + 1;
      });
      assert.ok(last, "the body scrolls to its last teacher");
      await click(page, "dialog[open] .sl-exam-dialog-cancel");
      await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 });
      const listed = (await fetchAs(admin, `/exam/api/years/${year.id}/classes`)).json;
      const classes = Array.isArray(listed) ? listed : listed.classes;
      assert.ok(Array.isArray(classes), JSON.stringify(listed).slice(0, 200));
      assert.ok(!classes.some((klass) => klass.name === "9xlong"), "Cancel created no class");
    } finally {
      await page.setViewport(viewport);
    }
  });

  test("the new school year dialog's last date opens its calendar in full, over the dialog's edge", async () => {
    const page = admin.page;
    await openPage(page, `/exam/?year=${year.id}`, '.sl-exam-bar .sl-exam-bar-crumb[data-position="year"]');
    await createInBar(page, "year");
    await page.waitForSelector('dialog[open] sl-date-input[name="endsOn"] .sl-date-input-toggle', { timeout: 20000 });
    await click(page, 'dialog[open] sl-date-input[name="endsOn"] .sl-date-input-toggle');
    await page.waitForSelector('dialog[open] sl-date-input[name="endsOn"] .sl-date-input-popup:not([hidden]) [role=grid]', { timeout: 5000 });
    const seen = await page.$eval('dialog[open] sl-date-input[name="endsOn"] .sl-date-input-popup', (popup) => {
      const rect = popup.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const low = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 4);
      return {
        inWindow: rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth,
        centre: popup.contains(hit),
        bottom: popup.contains(low),
      };
    });
    assert.deepEqual(seen, { inWindow: true, centre: true, bottom: true }, "the whole calendar is shown, not cut off by the dialog");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 }).catch(() => click(page, "dialog[open] .sl-exam-dialog-cancel"));
  });

  /** Whether `person` would show for the typed `query`, as the page decides (kept in step with `matchesPerson`). */
  function matchesHere(person, query) {
    const fold = (text) => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    const haystack = fold([person.familyName, person.givenName, person.username].filter(Boolean).join(" "));
    return fold(query).split(/\s+/).filter(Boolean).every((piece) => haystack.includes(piece));
  }
});

// The bar choosing a single choice for the teacher (`exam-navigation`,
// class-bound-teachers D7). The shared teacher is entered in many classes by
// now; this group enters them in only its own for a while, and gives the
// others back afterwards.
describe("the module bar chooses a single choice", () => {
  let teacher;
  let year;
  let single;
  let second;
  let saved = [];
  const teacherName = () => teacher.username.toLowerCase();

  /** Enters the teacher in exactly `classIds`, in the run's database. */
  function enteredIn(classIds) {
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("DELETE FROM class_teacher WHERE username = ?").run(teacherName());
      for (const classId of classIds) enterTeacher(db, classId, teacherName());
    } finally {
      db.close();
    }
  }

  /** The address the page settles on: the same for a second and a half. */
  async function settled(page) {
    let last = null;
    for (;;) {
      const now = `${new URL(page.url()).pathname}${new URL(page.url()).search}`;
      if (now === last) return now;
      last = now;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  /** What the bar shows chosen in the class and the course position. */
  async function chosen(page) {
    const seen = await readBar(page);
    return [seen.class?.chosen ?? null, seen.course?.chosen ?? null];
  }

  /** Another school year than the run's, to choose the run's from. */
  async function otherYear() {
    const { years } = (await fetchAs(teacher, "/exam/api/years")).json;
    const other = years.find((candidate) => candidate.id !== year.id);
    return other ?? (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2019/20", startsOn: "2019-09-02", summerStartsOn: "2020-02-10", endsOn: "2020-07-03" } })).json;
  }

  before(async () => {
    teacher = await sharedSession("teacher");
    await setPreferences(teacher, {});
    ({ year } = await examFixture(teacher));
    const { db } = openDatabase(run.databasePath);
    try {
      saved = db.prepare("SELECT class_id FROM class_teacher WHERE username = ?").all(teacherName()).map((row) => row.class_id);
    } finally {
      db.close();
    }
    single = (await createClassFor(teacher, year.id, { name: "9XPS", students: [] })).json;
    second = (await createClassFor(teacher, year.id, { name: "9XPT", students: [] })).json;
    await fetchAs(teacher, `/exam/api/classes/${single.id}/courses`, { method: "POST", body: { subject: "PSA", language: "de" } });
  });

  after(async () => {
    if (!teacher) return;
    enteredIn(saved);
    for (const klass of [single, second]) {
      if (!klass) continue;
      const courses = (await fetchAs(await sharedSession("admin"), `/exam/api/classes/${klass.id}`)).json?.courses ?? [];
      for (const course of courses) await fetchAs(await sharedSession("admin"), `/exam/api/courses/${course.id}`, { method: "DELETE" });
      await deleteClassAsAdmin(klass.id);
    }
  });

  test("a teacher with one class and one course stays on the start page, whose card leads to the gradebook in one click", async () => {
    enteredIn([single.id]);
    const course = (await fetchAs(teacher, `/exam/api/classes/${single.id}`)).json.courses[0];
    const page = teacher.page;
    await openPage(page, "/exam/", `.sl-exam-home-courses .sl-exam-course-card[data-course="${course.id}"]`);
    assert.equal(await settled(page), "/exam/", "the start page stays open (exam-breadcrumb-and-start-page D10)");
    assert.deepEqual(await chosen(page), [null, null]);
    assert.equal(await page.$eval(".sl-exam-home-quiet", (line) => line.textContent), "Nothing is due this week.", "9XPS has nothing due: one quiet line");
    assert.equal(await page.$eval(`.sl-exam-course-card[data-course="${course.id}"] h3`, (heading) => heading.textContent.trim()), "9XPS · PSA");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, `.sl-exam-course-card[data-course="${course.id}"] .sl-exam-course-card-gradebook`)]);
    assert.equal(new URL(page.url()).pathname, `/exam/courses/${course.id}/gradebook`, "one click to the gradebook of PSA 9XPS");
    // The class chosen already is the way back to the class overview: it stays open.
    await page.waitForSelector(".sl-exam-bar", { visible: true, timeout: 20000 });
    await chooseInBar(page, "class", "9XPS");
    assert.equal(await settled(page), `/exam/classes/${single.id}`, "Back to the class overview: it stays open");
    assert.deepEqual(await chosen(page), ["9XPS", null]);
  });

  test("a year chosen in the bar leads a teacher with one class and several courses to the class page with no course chosen", async () => {
    enteredIn([single.id]);
    const extra = (await fetchAs(teacher, `/exam/api/classes/${single.id}/courses`, { method: "POST", body: { subject: "PSB", language: "de" } })).json;
    try {
      const page = teacher.page;
      await openPage(page, `/exam/?year=${(await otherYear()).id}`, ".sl-exam-bar");
      await chooseInBar(page, "year", { value: year.id });
      assert.equal(await settled(page), `/exam/classes/${single.id}`);
      assert.deepEqual(await chosen(page), ["9XPS", null]);
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${extra.id}`, { method: "DELETE" });
    }
  });

  test("a year chosen in the bar leaves a teacher with several classes on the year's start page with no class chosen", async () => {
    enteredIn([single.id, second.id]);
    const page = teacher.page;
    await openPage(page, `/exam/?year=${(await otherYear()).id}`, ".sl-exam-bar");
    await chooseInBar(page, "year", { value: year.id });
    assert.equal(await settled(page), `/exam/?year=${year.id}`);
    assert.deepEqual(await chosen(page), [null, null]);
    // A class the teacher chooses in the bar stays open, even with a single course (teacher-search-and-class-switch D5).
    await chooseInBar(page, "class", "9XPS");
    assert.equal(await settled(page), `/exam/classes/${single.id}`, "choosing the class with one course stays on its class page");
    assert.deepEqual(await chosen(page), ["9XPS", null]);
  });

  test("switching the class on a class page stays on the chosen class's page, even with a single course", async () => {
    enteredIn([single.id, second.id]);
    const page = teacher.page;
    await openPage(page, `/exam/classes/${second.id}`, "sl-exam-class .sl-exam-course-add");
    assert.equal(await settled(page), `/exam/classes/${second.id}`);
    await chooseInBar(page, "class", "9XPS");
    assert.equal(await settled(page), `/exam/classes/${single.id}`, "the class page of 9XPS opens and stays open");
    assert.deepEqual(await chosen(page), ["9XPS", null], "with no course chosen");
  });

  test("a year chosen in the bar still leads through a single class to its single course", async () => {
    enteredIn([single.id]);
    const course = (await fetchAs(teacher, `/exam/api/classes/${single.id}`)).json.courses[0];
    const other = await otherYear();
    const page = teacher.page;
    await openPage(page, `/exam/?year=${other.id}`, ".sl-exam-bar");
    assert.equal(await settled(page), `/exam/?year=${other.id}`, "the other year's overview stays: it was named");
    await chooseInBar(page, "year", { value: year.id });
    assert.equal(await settled(page), `/exam/courses/${course.id}`, "the config sheet of PSA 9XPS opens");
    assert.deepEqual(await chosen(page), ["9XPS", "PSA"]);
  });
});

describe("copying a test into a course", () => {
  // A username the directory does not know: the classes need someone on their rosters.
  const pupil = "ct-pupil";
  let admin;
  let student;
  let teacher;
  let categoryId;
  let year;
  let sourceCourse;
  let targetCourse;
  let tls;
  let leaky;
  const openSittings = [];
  const ids = {};

  function database(fn) {
    const { db } = openDatabase(run.databasePath);
    try {
      return fn(db);
    } finally {
      db.close();
    }
  }

  /** A new choice question of the checks' category named `name`. */
  async function newQuestion(name, overrides = {}) {
    const created = await fetchAs(teacher, "/exam/api/pool/questions", {
      method: "POST",
      body: {
        categoryId,
        type: "multichoice",
        nameDe: name,
        nameEn: name,
        textDe: `<p>${name}: was ist richtig?</p>`,
        textEn: `<p>${name}: what is right?</p>`,
        answers: [
          { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
          { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
        ],
        ...overrides,
      },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json.question.id;
  }

  /** A course `subject` of a new class `name` of `yearId`, the teacher entered in it unless `as` is the admin. */
  async function courseOf(yearId, name, subject, { as = null, weights } = {}) {
    const klass = as ? await fetchAs(as, `/exam/api/years/${yearId}/classes`, { method: "POST", body: { name, students: [pupil] } }) : await createClassFor(teacher, yearId, { name, students: [pupil] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    const created = await fetchAs(as ?? teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject, language: "de", ...(weights ? { weights } : {}) } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json;
  }

  async function onlineTest(courseId, name, questionIds) {
    const created = await fetchAs(teacher, `/exam/api/courses/${courseId}/tests`, { method: "POST", body: { name, questionIds } });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    return created.json;
  }

  /** Opens a sitting of the online test `testId` now, so the test has begun. */
  async function opened(testId) {
    const sitting = await fetchAs(teacher, `/exam/api/tests/${testId}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() - 60000).toISOString(), closesAt: new Date(Date.now() + 50 * 60000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    openSittings.push(sitting.json.id);
    return sitting.json;
  }

  const copy = (as, testId, body) => fetchAs(as, `/exam/api/tests/${testId}/copy`, { method: "POST", body });
  const testsOf = (courseId) => database((db) => db.prepare("SELECT COUNT(*) AS n FROM test WHERE course_id = ?").get(courseId).n);
  const columnsOf = (courseId) => database((db) => db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?").get(courseId).n);
  const usageOf = async (questionId) => (await fetchAs(teacher, `/exam/api/pool/questions/${questionId}`)).json.usage;

  before(async () => {
    admin = await sharedSession("admin");
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    await setPreferences(teacher, {});
    const fixture = await examFixture(teacher);
    year = fixture.year;
    categoryId = (await fetchAs(teacher, `/exam/api/pool/questions/${fixture.questions[0].id}`)).json.categoryId;
    for (const name of ["one", "two", "three", "four", "five", "retired", "deleted", "freetext", "gone", "goneToo", "promoted"]) {
      ids[name] = await newQuestion(`Kopie ${name}`);
    }
    ids.free = await newQuestion("Kopie Freitext", { type: "freetext", solutionDe: "<p>So.</p>", solutionEn: "<p>So.</p>", answers: [] });
    sourceCourse = await courseOf(year.id, "9XCC", "NVS");
    targetCourse = await courseOf(year.id, "9XCA", "NVS");
  });

  after(async () => {
    for (const sittingId of openSittings) await fetchAs(teacher, `/exam/api/sittings/${sittingId}/end`, { method: "POST" });
  });

  test("an online test copied: order and weights kept, the pool's current text, usage for the target, and the source unchanged", async () => {
    tls = await onlineTest(sourceCourse.id, "TLS", [ids.one, ids.two, ids.three]);
    const heavy = tls.questions.find((q) => q.questionId === ids.two);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${tls.id}/questions/${heavy.id}`, { method: "PUT", body: { weight: 3 } })).status, 200);
    await opened(tls.id);
    // Corrected in the pool after the source began: the source keeps its version.
    database((db) => db.prepare("UPDATE question SET text_de = '<p>Korrigiert</p>' WHERE id = ?").run(ids.one));
    const before = (await fetchAs(teacher, `/exam/api/tests/${tls.id}`)).json;

    const copied = await copy(teacher, tls.id, { courseId: targetCourse.id, name: "TLS" });
    assert.equal(copied.status, 200, JSON.stringify(copied.json));
    const made = copied.json;
    assert.deepEqual([made.kind, made.course.id, made.name, made.sittings.length, made.begun, made.started], ["online", targetCourse.id, "TLS", 0, false, false]);
    assert.deepEqual(made.questions.map((q) => [q.questionId, q.weight]), [[ids.one, 1], [ids.two, 3], [ids.three, 1]], "order and weights");
    assert.equal(made.questions[0].textDe, "<p>Korrigiert</p>", "the pool's text, not the source's snapshot");
    assert.deepEqual(made.leftOut, []);

    const after = (await fetchAs(teacher, `/exam/api/tests/${tls.id}`)).json;
    assert.deepEqual(after.questions, before.questions, "the source's snapshot stays");
    assert.notEqual(after.questions[0].textDe, "<p>Korrigiert</p>");
    assert.deepEqual(after.sittings.map((s) => s.id), before.sittings.map((s) => s.id), "its sittings stay");
    const usage = await usageOf(ids.one);
    assert.ok(usage.some((u) => u.testId === tls.id && u.courseId === sourceCourse.id), "the source's use stays");
    assert.ok(usage.some((u) => u.testId === made.id && u.courseId === targetCourse.id), "the copy's use is recorded for the target");

    // The same course gives a second variant.
    const variant = await copy(teacher, tls.id, { courseId: sourceCourse.id, name: "TLS B" });
    assert.equal(variant.status, 200, JSON.stringify(variant.json));
    assert.equal(variant.json.course.id, sourceCourse.id);
  });

  test("a test on paper copied keeps its groups, weights and answer lines, and gets a column in the target", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${sourceCourse.id}/offline-tests`, {
      method: "POST",
      body: { name: "Quickie REST", durationMinutes: 15, gradebookKind: "shorttest", questionIds: [ids.one, ids.free, ids.two] },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const paper = created.json;
    const byId = (id) => paper.questions.find((q) => q.questionId === id);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${paper.id}/questions/${byId(ids.free).id}`, { method: "PUT", body: { weight: 3, answerLines: 10 } })).status, 200);
    const withB = await fetchAs(teacher, `/exam/api/tests/${paper.id}`, { method: "PUT", body: { questionIds: [ids.four, ids.five, ids.one], group: "B" } });
    assert.equal(withB.status, 200, JSON.stringify(withB.json));

    const copied = await copy(teacher, paper.id, { courseId: targetCourse.id, name: "Quickie REST 9a", gradebookKind: "test" });
    assert.equal(copied.status, 200, JSON.stringify(copied.json));
    const made = copied.json;
    assert.deepEqual([made.kind, made.paper, made.twoGroups, made.gradebookKind, made.durationS], ["offline", true, true, "test", 900]);
    const group = (g) => made.questions.filter((q) => q.group === g).map((q) => [q.questionId, q.weight, q.type === "freetext" ? q.answerLines : null]);
    assert.deepEqual(group("A"), [[ids.one, 1, null], [ids.free, 3, 10], [ids.two, 1, null]]);
    assert.deepEqual(group("B"), [[ids.four, 1, null], [ids.five, 1, null], [ids.one, 1, null]], "group B, a question in both groups in both");
    const column = database((db) => db.prepare("SELECT course_id, kind, name FROM assessment WHERE id = ?").get(made.assessmentId));
    assert.deepEqual({ ...column }, { course_id: targetCourse.id, kind: "test", name: "Quickie REST 9a" });
    assert.notEqual(made.assessmentId, paper.assessmentId);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${paper.id}`)).json.gradebookKind, "shorttest", "the source keeps its column");
  });

  test("an offline test with handouts copied keeps its handouts, duration and variables, and can be planned", async () => {
    const created = await fetchAs(teacher, `/exam/api/courses/${sourceCourse.id}/offline-tests`, {
      method: "POST",
      body: { name: "Long test", durationMinutes: 100, gradebookKind: "test", handoutA: "test-exam-variables-handout.md", handoutB: "test-exam-handout-b.md" },
    });
    assert.equal(created.status, 200, JSON.stringify(created.json));
    const source = created.json;
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${source.id}/variables`, { method: "PUT", body: { values: { FRANKLYN_PIN: "E07" } } })).status, 200);

    const copied = await copy(teacher, source.id, { courseId: targetCourse.id, name: "Long test", gradebookKind: "test" });
    assert.equal(copied.status, 200, JSON.stringify(copied.json));
    const made = copied.json;
    assert.deepEqual(made.handouts.map((h) => [h.group, h.path]), source.handouts.map((h) => [h.group, h.path]));
    assert.equal(made.durationS, 6000);
    assert.equal(made.variables.find((v) => v.name === "FRANKLYN_PIN").value, "E07");
    assert.equal(made.variables.find((v) => v.name === "CLASS").value, "9XCA", "the module fills CLASS for the copy's class");
    assert.equal(database((db) => db.prepare("SELECT course_id FROM assessment WHERE id = ?").get(made.assessmentId).course_id), targetCourse.id);
    const planned = await fetchAs(teacher, `/exam/api/tests/${made.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString() } });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
  });

  test("a retired, a deleted and a question become free-text are left out and named; an emptied group A takes group B's", async () => {
    leaky = await onlineTest(sourceCourse.id, "Leaky", [ids.retired, ids.three, ids.deleted, ids.freetext]);
    const paper = (
      await fetchAs(teacher, `/exam/api/courses/${sourceCourse.id}/offline-tests`, {
        method: "POST",
        body: { name: "Promoted", durationMinutes: 20, gradebookKind: "test", questionIds: [ids.retired] },
      })
    ).json;
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${paper.id}`, { method: "PUT", body: { questionIds: [ids.promoted], group: "B" } })).status, 200);
    await opened(leaky.id);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${ids.retired}/retire`, { method: "POST" })).status, 200);
    assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${ids.deleted}`, { method: "DELETE" })).status, 200);
    database((db) => {
      db.prepare("UPDATE question SET type = 'freetext', solution_de = '<p>So.</p>', solution_en = '<p>So.</p>' WHERE id = ?").run(ids.freetext);
      db.prepare("DELETE FROM answer WHERE question_id = ?").run(ids.freetext);
    });

    const copied = await copy(teacher, leaky.id, { courseId: targetCourse.id, name: "Leaky" });
    assert.equal(copied.status, 200, JSON.stringify(copied.json));
    assert.deepEqual(copied.json.questions.map((q) => q.questionId), [ids.three]);
    assert.deepEqual(
      copied.json.leftOut,
      [
        { name: "Kopie retired", reason: "retired" },
        { name: "Kopie deleted", reason: "deleted" },
        { name: "Kopie freetext", reason: "freetext" },
      ]
    );

    const promoted = await copy(teacher, paper.id, { courseId: targetCourse.id, name: "Promoted", gradebookKind: "test" });
    assert.equal(promoted.status, 200, JSON.stringify(promoted.json));
    assert.deepEqual(promoted.json.questions.map((q) => [q.questionId, q.group]), [[ids.promoted, "A"]], "group B's question is group A's now");
    assert.equal(promoted.json.twoGroups, false);
    assert.deepEqual(promoted.json.leftOut, [{ name: "Kopie retired", reason: "retired" }]);
  });

  test("a test with no question left is refused with their names, and nothing is created", async () => {
    const online = await onlineTest(sourceCourse.id, "Gone", [ids.gone]);
    await opened(online.id);
    const paper = (
      await fetchAs(teacher, `/exam/api/courses/${sourceCourse.id}/offline-tests`, { method: "POST", body: { name: "Gone too", durationMinutes: 20, gradebookKind: "test", questionIds: [ids.goneToo] } })
    ).json;
    const sitting = await fetchAs(teacher, `/exam/api/tests/${paper.id}/sittings`, { method: "POST", body: { opensAt: new Date(Date.now() + 60000).toISOString() } });
    assert.equal(sitting.status, 200, JSON.stringify(sitting.json));
    assert.equal((await fetchAs(teacher, `/exam/api/sittings/${sitting.json.id}/start`, { method: "POST" })).status, 200);
    openSittings.push(sitting.json.id);
    for (const id of [ids.gone, ids.goneToo]) assert.equal((await fetchAs(teacher, `/exam/api/pool/questions/${id}`, { method: "DELETE" })).status, 200);

    const [tests, columns] = [testsOf(targetCourse.id), columnsOf(targetCourse.id)];
    const refused = await copy(teacher, online.id, { courseId: targetCourse.id, name: "Gone" });
    assert.equal(refused.status, 409);
    assert.match(refused.json.error, /Kopie gone/);
    const refusedPaper = await copy(teacher, paper.id, { courseId: targetCourse.id, name: "Gone too", gradebookKind: "test" });
    assert.equal(refusedPaper.status, 409);
    assert.match(refusedPaper.json.error, /Kopie goneToo/);
    assert.deepEqual([testsOf(targetCourse.id), columnsOf(targetCourse.id)], [tests, columns], "no test and no column");
  });

  test("copying stays in the session's classes and open years, is a teacher's, and offers only the categories the target uses", async () => {
    // A class the teacher is not entered in: neither a target nor a source.
    const foreign = await courseOf(year.id, "9XCZ", "NVS", { as: admin });
    const before = testsOf(foreign.id);
    assert.equal((await copy(teacher, tls.id, { courseId: foreign.id, name: "TLS" })).status, 404);
    assert.equal(testsOf(foreign.id), before);
    const foreignTest = await fetchAs(admin, `/exam/api/courses/${foreign.id}/tests`, { method: "POST", body: { name: "Foreign", questionIds: [ids.one] } });
    assert.equal(foreignTest.status, 200, JSON.stringify(foreignTest.json));
    assert.equal((await copy(teacher, foreignTest.json.id, { courseId: targetCourse.id, name: "Foreign" })).status, 404);
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${foreignTest.json.id}/copy-targets`)).status, 404);
    const targets = (await fetchAs(teacher, `/exam/api/tests/${tls.id}/copy-targets`)).json;
    const offered = targets.years.flatMap((y) => y.classes.flatMap((c) => c.courses.map((course) => course.id)));
    assert.ok(offered.includes(sourceCourse.id) && offered.includes(targetCourse.id), "the source's own course and the other one");
    assert.ok(!offered.includes(foreign.id), "not a course of a class the teacher is not entered in");

    // A closed year: its test is copied into the current year, and none of its courses is a target.
    const past = (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2017/18", startsOn: "2017-09-04", summerStartsOn: "2018-02-12", endsOn: "2018-06-29" } })).json;
    const pastCourse = await courseOf(past.id, "4XCO", "NVS");
    const old = await onlineTest(pastCourse.id, "Old", [ids.one]);
    assert.equal((await fetchAs(admin, `/exam/api/years/${past.id}/close`, { method: "POST" })).status, 200);
    const fromClosed = await copy(teacher, old.id, { courseId: targetCourse.id, name: "Old" });
    assert.equal(fromClosed.status, 200, JSON.stringify(fromClosed.json));
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${old.id}`)).json.name, "Old");
    const intoClosed = await copy(teacher, tls.id, { courseId: pastCourse.id, name: "TLS" });
    assert.equal(intoClosed.status, 409);
    assert.match(intoClosed.json.error, /school year is closed/);
    assert.ok(!(await fetchAs(teacher, `/exam/api/tests/${old.id}/copy-targets`)).json.years.some((y) => y.id === past.id), "a closed year is offered no more");

    // A student.
    const count = testsOf(targetCourse.id);
    assert.equal((await copy(student, tls.id, { courseId: targetCourse.id, name: "TLS" })).status, 403);
    assert.equal((await fetchAs(student, `/exam/api/tests/${tls.id}/copy-targets`)).status, 403);
    assert.equal(testsOf(targetCourse.id), count);

    // A target that weighs short tests at 0 %, and one that weighs both at 0 %.
    const short = (
      await fetchAs(teacher, `/exam/api/courses/${sourceCourse.id}/offline-tests`, { method: "POST", body: { name: "Short", durationMinutes: 20, gradebookKind: "shorttest", handoutA: "test-exam-handout.md" } })
    ).json;
    const testsOnly = await courseOf(year.id, "9XCT", "NVS", { weights: { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 } });
    const neither = await courseOf(year.id, "9XCN", "NVS", { weights: { onlineTests: 70, manualTests: 0, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 } });
    const listed = (await fetchAs(teacher, `/exam/api/tests/${short.id}/copy-targets`)).json.years.flatMap((y) => y.classes.flatMap((c) => c.courses));
    assert.deepEqual(listed.find((c) => c.id === testsOnly.id).offlineKinds, ["test"]);
    assert.deepEqual(listed.find((c) => c.id === neither.id).offlineKinds, []);
    const wrongKind = await copy(teacher, short.id, { courseId: testsOnly.id, name: "Short", gradebookKind: "shorttest" });
    assert.equal(wrongKind.status, 400);
    assert.match(wrongKind.json.error, /0 %/);
    const noKind = await copy(teacher, short.id, { courseId: neither.id, name: "Short", gradebookKind: "test" });
    assert.equal(noKind.status, 400);
    assert.match(noKind.json.error, /takes no offline test/);
    assert.deepEqual([testsOf(testsOnly.id), testsOf(neither.id), columnsOf(testsOnly.id), columnsOf(neither.id)], [0, 0, 0, 0]);
    assert.equal((await copy(teacher, short.id, { courseId: testsOnly.id, name: "Short", gradebookKind: "test" })).status, 200);
  });
  test("in the browser: a teacher copies a test that has begun to another course, lands on the copy with that course in the bar, changes it and plans a sitting; what was left out is named once", async () => {
    const page = teacher.page;
    const target = ".sl-exam-test-copy-form select[name=courseId]";
    await openPage(page, `/exam/tests/${tls.id}`, ".sl-exam-test");
    await testMenu(page, "copy");
    await page.waitForSelector(target, { timeout: 10000 });
    assert.equal(await page.$eval(target, (select) => select.value), String(sourceCourse.id), "preset to the test's own course");
    assert.equal(await page.$eval(".sl-exam-test-copy-form input[name=name]", (input) => input.value), "TLS", "the name preset");
    await page.select(target, String(targetCourse.id));
    await page.$eval(".sl-exam-test-copy-form input[name=name]", (input) => (input.value = ""));
    await page.type(".sl-exam-test-copy-form input[name=name]", "TLS 9a");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-test-copy-form button[type=submit]")]);
    const copyId = Number(new URL(page.url()).pathname.split("/").pop());
    assert.notEqual(copyId, tls.id);
    await page.waitForSelector(".sl-exam-test-questions .sl-exam-test-remove", { timeout: 20000 });
    assert.equal(await page.$eval('.sl-exam-bar .sl-exam-bar-position[data-position="course"] [aria-selected="true"]', (entry) => entry.dataset.value), String(targetCourse.id), "the target course chosen in the bar");
    assert.equal(await page.$(".sl-exam-test-copy-left-out"), null, "nothing was left out");

    const copied = (await fetchAs(teacher, `/exam/api/tests/${copyId}`)).json;
    assert.deepEqual([copied.name, copied.course.id, copied.questions.length], ["TLS 9a", targetCourse.id, 3]);
    const first = copied.questions[0];
    const remove = `.sl-exam-test-questions > li[data-question="${first.id}"] .sl-exam-test-remove`;
    await click(page, remove);
    await page.waitForFunction(() => document.querySelectorAll(".sl-exam-test-questions > li").length === 2, { timeout: 10000 });
    const planned = await fetchAs(teacher, `/exam/api/tests/${copyId}/sittings`, {
      method: "POST",
      body: { opensAt: new Date(Date.now() + 24 * 3600000).toISOString(), closesAt: new Date(Date.now() + 25 * 3600000).toISOString(), durationMinutes: 15 },
    });
    assert.equal(planned.status, 200, JSON.stringify(planned.json));
    assert.equal((await fetchAs(teacher, `/exam/api/tests/${tls.id}`)).json.questions.length, 3, "the source is unchanged");
    const usage = await usageOf(first.questionId);
    assert.ok(usage.some((u) => u.testId === tls.id), "the removed question's usage lists the source");
    assert.ok(!usage.some((u) => u.testId === copyId), "but not the copy");

    // The questions left out are named on the copy's page, once.
    await openPage(page, `/exam/tests/${leaky.id}`, ".sl-exam-test");
    await testMenu(page, "copy");
    await page.waitForSelector(target, { timeout: 10000 });
    await page.select(target, String(targetCourse.id));
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-test-copy-form button[type=submit]")]);
    await page.waitForSelector(".sl-exam-test-copy-left-out li", { timeout: 20000 });
    const named = await page.$$eval(".sl-exam-test-copy-left-out li", (items) => items.map((li) => li.textContent));
    assert.equal(named.length, 3);
    for (const name of ["Kopie retired", "Kopie deleted", "Kopie freetext"]) assert.ok(named.some((line) => line.includes(name)), `${name} is named`);
    await openPage(page, page.url(), ".sl-exam-test-questions");
    assert.equal(await page.$(".sl-exam-test-copy-left-out"), null, "once only");
  });
});

describe("the submission platform against a fake GitHub", () => {
  const platformWeights = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 15, participation: 0, homework: 15 };
  const org = "2627-WMC";
  let github;
  let student;
  let teacher;
  let course;
  let due;

  before(async () => {
    const { startFakeGitHub } = await import("./fake-github.js");
    github = await startFakeGitHub();
    github.addClassroom(org, "9xsub");
    // The sessions first: they start the instance this run restarts. Its own process reaches the
    // fake on 127.0.0.1; the token is the fake's, never a real one.
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    const admin = await sharedSession("admin");
    await restartApplication({ env: { SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url } });
    assert.match(applicationOutput(), /Submission platform: Classroom 50/);
    for (const session of [student, teacher, admin]) await reauthenticate(session);
    let year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    if (!year) {
      year = (await fetchAs(teacher, "/exam/api/years", { method: "POST", body: { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" } })).json;
    }
    const today = viennaLocal(new Date().toISOString()).date;
    due = today >= year.startsOn && today <= year.endsOn ? today : year.endsOn;
    const klass = await createClassFor(teacher, year.id, { name: "9XSUB", students: [student.username] });
    assert.equal(klass.status, 200, JSON.stringify(klass.json));
    course = (await fetchAs(teacher, `/exam/api/classes/${klass.json.id}/courses`, { method: "POST", body: { subject: "WMC", language: "de", weights: platformWeights } })).json;
  });

  after(async () => {
    await restartApplication({ env: { SUBMISSION_PLATFORM: "", CLASSROOM50_TOKEN: "", CLASSROOM50_API_URL: "" } });
    for (const role of ["student", "teacher", "admin"]) await reauthenticate(await sharedSession(role));
    await github?.close();
  });

  test("a teacher binds the course, creates a homework and a project with their assignments; REPO_LINK prints the accept link; the student sees the homework; a rename follows", async () => {
    const page = teacher.page;
    await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-submission-binding .sl-exam-submission-org");
    await page.type(".sl-exam-submission-org", org);
    await page.type(".sl-exam-submission-classroom", "9xsub");
    await click(page, ".sl-exam-submission-bind");
    await page.waitForFunction(() => document.querySelector(".sl-exam-submission-binding-current")?.textContent.includes("9xsub"), { timeout: 15000 });

    // A homework from the sheet's +: the option is there and ticked.
    await openPage(page, `/exam/courses/${course.id}/gradebook`, ".sl-exam-sheet");
    const add = '.sl-exam-add[title*="Hausübung"], .sl-exam-add[title*="Homework"]';
    await page.waitForSelector(add, { timeout: 10000 });
    await click(page, add);
    await page.waitForSelector("dialog[open] .sl-exam-submission-option", { timeout: 10000 });
    assert.equal(await page.$eval("dialog[open] .sl-exam-submission-option", (box) => box.checked), true, "ticked in a bound course");
    await page.type("dialog[open] input[name=name]", "HÜ Abgabe");
    await page.$eval(
      "dialog[open] sl-date-input",
      (input, value) => {
        input.value = value;
        input.dispatchEvent(new Event("change"));
      },
      due
    );
    await click(page, "dialog[open] button[type=submit]");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 15000 });
    const slugs = await eventually(
      () => github.assignments(org, "9xsub").assignments.map((entry) => entry.slug),
      (list) => list.includes("hue-abgabe")
    );
    assert.ok(slugs.includes("hue-abgabe"), `the homework's assignment is in assignments.json: ${slugs}`);

    // The student's Exams page lists it with its accept link.
    await openPage(student.page, "/exam/my", ".sl-exam-my-homework-link");
    const link = await student.page.$eval(".sl-exam-my-homework-link", (a) => a.href);
    assert.equal(link, `https://classroom50.org/${org}/9xsub/assignments/hue-abgabe/accept`);

    // A project with its assignment; its handout's REPO_LINK is the accept link, read-only, and in the print.
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "project", name: "Webshop Abgabe", date: due } });
    assert.equal(created.json.assignment.state, "created", JSON.stringify(created.json));
    const project = created.json.id;
    await fetchAs(teacher, `/exam/api/projects/${project}/handouts`, { method: "POST", body: { path: "test-exam-project-handout-2.md" } });
    await fetchAs(teacher, `/exam/api/projects/${project}/planned-start`, { method: "PUT", body: { date: due } });
    await openPage(page, `/exam/projects/${project}`, ".sl-exam-submission-panel .sl-exam-submission-accept");
    assert.equal(await page.$eval('.sl-exam-variables li[data-variable="REPO_LINK"]', (li) => li.dataset.auto), "1", "REPO_LINK is read-only");
    const accept = `https://classroom50.org/${org}/9xsub/assignments/webshop-abgabe/accept`;
    assert.equal(await page.$eval(".sl-exam-submission-panel .sl-exam-submission-accept", (a) => a.href), accept);
    await openPage(page, `/exam/projects/${project}/handouts/1/print`, "body");
    assert.ok((await page.content()).includes(accept), "the print shows the accept link");

    // A rename in the column dialog follows into assignments.json; the slug stays.
    const renamed = await fetchAs(teacher, `/exam/api/assessments/${created.json.id}`, { method: "PUT", body: { name: "Webshop Endabgabe" } });
    assert.equal(renamed.json.assignment.slug, "webshop-abgabe");
    const entry = github.assignments(org, "9xsub").assignments.find((candidate) => candidate.slug === "webshop-abgabe");
    assert.equal(entry.name, "Webshop Endabgabe");
  });

  test("a homework's handout: chosen in the column dialog, REPO_LINK the accept link, a value filled; the student opens it from /exam/my, later under earlier homework, hidden by a future date", async () => {
    const page = teacher.page;
    if (!(await fetchAs(teacher, `/exam/api/courses/${course.id}/submission`)).json.binding) {
      await fetchAs(teacher, `/exam/api/courses/${course.id}/submission`, { method: "PUT", body: { org, classroom: "9xsub" } });
    }
    const year = (await fetchAs(teacher, "/exam/api/years")).json.current;
    const shift = (days) => new Date(Date.parse(`${due}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    const created = await fetchAs(teacher, `/exam/api/courses/${course.id}/assessments`, { method: "POST", body: { kind: "homework", name: "HÜ Angabe", date: due } });
    assert.equal(created.json.assignment.state, "created", JSON.stringify(created.json));
    const homework = created.json.id;
    const accept = `https://classroom50.org/${org}/9xsub/assignments/hue-angabe/accept`;

    // The column dialog: choose the handout in the picker; REPO_LINK is the module's, DEADLINE_TIME missing and red.
    await openPage(page, `/exam/courses/${course.id}/gradebook`, ".sl-exam-sheet");
    const head = `th[data-column="${homework}"] button.sl-exam-column-edit`;
    await page.waitForSelector(head, { timeout: 20000 });
    await click(page, head);
    await page.waitForSelector("dialog[open] .sl-exam-homework-handout-choose", { timeout: 10000 });
    await click(page, "dialog[open] .sl-exam-homework-handout-choose");
    await page.waitForSelector("dialog[open] .sl-exam-picker-choose", { timeout: 10000 });
    await page.type("dialog[open] .sl-exam-picker-search", "test-exam-homework-handout");
    await click(page, 'dialog[open] .sl-exam-picker-choose[data-path="test-exam-homework-handout.md"]');
    await page.waitForSelector(".sl-exam-homework-handout .sl-exam-handout-path", { timeout: 10000 });
    assert.equal(await page.$eval(".sl-exam-homework-handout .sl-exam-handout-path", (code) => code.textContent), "test-exam-homework-handout.md");
    assert.equal(await page.$eval('.sl-exam-homework-handout li[data-variable="REPO_LINK"]', (li) => li.dataset.auto), "1", "REPO_LINK is read-only");
    assert.equal(await page.$eval('.sl-exam-homework-handout li[data-variable="REPO_LINK"] .sl-exam-variable-auto', (span) => span.textContent), accept);
    assert.ok(await page.$('.sl-exam-homework-handout li[data-variable="DEADLINE_TIME"] .sl-exam-variable-name.is-missing'), "a missing value in red");
    assert.equal(await page.$eval(".sl-exam-homework-handout .sl-exam-handout-print", (button) => button.disabled), true, "the print waits for the value");
    await page.type('.sl-exam-homework-handout input[name="variable-DEADLINE_TIME"]', "23:59");
    await page.$eval('.sl-exam-homework-handout input[name="variable-DEADLINE_TIME"]', (input) => input.dispatchEvent(new Event("change")));
    await page.waitForSelector(".sl-exam-homework-handout a.sl-exam-handout-print", { timeout: 10000 });
    assert.equal(await page.$('.sl-exam-homework-handout .sl-exam-variable-name.is-missing'), null, "nothing missing any more");

    // The student opens it from /exam/my with the accept link filled.
    await openPage(student.page, "/exam/my", `li[data-homework="${homework}"] .sl-exam-my-homework-handout`);
    assert.equal(await student.page.$eval(`li[data-homework="${homework}"] .sl-exam-my-homework-link`, (a) => a.href), accept);
    await openPage(student.page, `/exam/my/homework/${homework}/handout`, ".sl-exam-handout");
    const text = await student.page.$eval(".sl-exam-handout", (div) => div.textContent);
    assert.ok(text.includes("HOMEWORK-TASK"), text);
    assert.ok(text.includes(accept), "REPO_LINK is the accept link");
    assert.ok(text.includes("23:59"));
    assert.ok(text.includes(`Abgabe ${due.split("-").reverse().join(".")}`), "DUE_DATE");
    assert.ok(!text.includes("HOMEWORK-SOLUTION"), "no solution for the student");

    // Past its due date it moves to the earlier homework; a future visible-from date hides it.
    if (shift(-1) >= year.startsOn) {
      await fetchAs(teacher, `/exam/api/assessments/${homework}`, { method: "PUT", body: { date: shift(-1) } });
      await fetchAs(teacher, `/exam/api/columns/${homework}/handout`, { method: "PUT", body: { visibleFrom: shift(-1) } });
      await openPage(student.page, "/exam/my", ".sl-exam-my-homework-earlier");
      assert.ok(await student.page.$(`.sl-exam-my-homework-earlier li[data-homework="${homework}"] .sl-exam-my-homework-handout`), "under earlier homework");
    }
    if (shift(1) <= year.endsOn) {
      await fetchAs(teacher, `/exam/api/assessments/${homework}`, { method: "PUT", body: { date: shift(1) } });
      await fetchAs(teacher, `/exam/api/columns/${homework}/handout`, { method: "PUT", body: { visibleFrom: shift(1) } });
      await openPage(student.page, "/exam/my", "h1");
      assert.equal(await student.page.$(`li[data-homework="${homework}"]`), null, "a future visible-from date hides it, assignment or not");
      // A refusal lands where a path with nothing behind it lands, as for a project's handout.
      const refused = await fetchAs(student, `/exam/my/homework/${homework}/handout`);
      assert.ok(refused.status !== 200 || refused.servedFrom !== `/exam/my/homework/${homework}/handout`, "not served");
    }
  });

  test("the roster sync: a teacher previews and applies the first sync; a student added later is invited by itself; accepted, the panel shows them linked", async () => {
    const page = teacher.page;
    if (!(await fetchAs(teacher, `/exam/api/courses/${course.id}/submission`)).json.binding) {
      await fetchAs(teacher, `/exam/api/courses/${course.id}/submission`, { method: "PUT", body: { org, classroom: "9xsub" } });
    }
    const classId = course.classId;
    // The first sync on an empty roster: nothing to do, and from then on the server syncs by itself.
    await fetchAs(teacher, `/exam/api/classes/${classId}/roster/${encodeURIComponent(student.username)}`, { method: "DELETE" });
    await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-roster-sync .sl-exam-roster-sync-open");
    assert.match(await page.$eval(".sl-exam-roster-sync", (section) => section.textContent), /boterainer|GitHub/i, "the panel names where invitations come from");
    const writes = () => github.requests.filter((request) => request.method !== "GET").length;
    const before = writes();
    await click(page, ".sl-exam-roster-sync-open");
    await page.waitForSelector("dialog[open].sl-exam-roster-plan[data-ready]", { timeout: 20000 });
    assert.equal(writes(), before, "the preview wrote nothing");
    await click(page, "dialog[open] .sl-exam-roster-plan-apply");
    await page.waitForSelector("dialog[open].sl-exam-roster-plan[data-applied]", { timeout: 20000 });
    await click(page, "dialog[open] .sl-exam-roster-plan-close");
    await page.waitForFunction(() => /server syncs by itself|gleicht der Server von selbst/.test(document.querySelector(".sl-exam-roster-sync")?.textContent ?? ""), { timeout: 10000 });

    // A student added to the roster is invited without a click.
    const added = await fetchAs(teacher, `/exam/api/classes/${classId}/roster`, { method: "POST", body: { username: student.username } });
    assert.equal(added.status, 200, JSON.stringify(added.json));
    const invitations = await eventually(
      () => github.invitations.get(org) ?? [],
      (list) => list.length > 0
    );
    const state = (await fetchAs(teacher, `/exam/api/courses/${course.id}/submission/roster`)).json;
    assert.equal(invitations.length, 1, `the student is invited by their school address (state: ${JSON.stringify(state.students?.[student.username])}, error: ${JSON.stringify(state.error)})`);
    assert.equal(state.students[student.username].state, "invited");

    // Accepted in the fake: opening the panel records it, and the student is linked.
    github.accept(org, invitations[0].email, { id: 7_700_001, login: "demo-student-gh" });
    await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-roster-sync");
    await page.waitForFunction(() => /Verknüpft: 1|Linked: 1/.test(document.querySelector(".sl-exam-roster-sync")?.textContent ?? ""), { timeout: 20000 });
    await openPage(page, `/exam/classes/${classId}`, ".sl-exam-roster");
    await page.waitForSelector(`tr[data-username="${student.username}"] .sl-exam-roster-sync-state[data-state="linked"]`, { timeout: 20000 });
    assert.match(await page.$eval(`tr[data-username="${student.username}"] .sl-exam-roster-sync-state`, (cell) => cell.textContent), /@demo-student-gh/);
  });
});

describe("curricula and lesson plans (curriculum-and-lesson-plan)", () => {
  const periodList =
    "0=07:05-07:55,1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30," +
    "8=14:35-15:25,9=15:30-16:20,10=16:25-17:15,11=17:20-18:05,12=18:05-18:50,13=19:00-19:45,14=19:45-20:30,15=20:40-21:25,16=21:25-22:10";
  const periods = parsePeriods(periodList);
  const colleague = "tt-plan-colleague";
  const folder = "navigation-tests/(02) Second";
  const pages = {
    basics: `${folder}/(01) Basics (PRES).md`,
    queries: `${folder}/(02) Queries (PRES).md`,
    panache: `${folder}/(03) Panache (EXE).md`,
    tech: `${folder}/(03) Panache (TECH).md`,
    teachers: "test-fileperms-teachers.md",
    homework: `${folder}/(03) Panache (HW).md`,
    info: "test-md-file.md",
    hidden: "test-fileperms-nobody.md",
  };
  let teacher;
  let admin;
  let student;
  let page;
  let year;
  let klass;
  let course;
  let curriculum;

  /** The lesson `date`, `period` of the plan's grid. */
  const cell = (date, period) => `.sl-exam-plan-cell[data-key="${date}|${period}"]`;
  /** What each lesson holds, from the API: `{ "date|period": "Name+text" }` for the lessons named. */
  async function contents(...keys) {
    const plan = (await fetchAs(teacher, `/exam/api/courses/${course.id}/plan`)).json;
    const all = new Map(plan.weeks.flatMap((week) => week.lessons.filter(Boolean)).map((lesson) => [`${lesson.date}|${lesson.period}`, lesson.entries.map((entry) => entry.name ?? entry.text).join("+") || "-"]));
    return keys.map((key) => all.get(key) ?? "?");
  }
  /** What each lesson shows on the open plan page: page names and texts joined by `+`, `-` for none - read once the page has drawn the answer. */
  const shown = (...keys) =>
    page.evaluate(
      (wanted) =>
        wanted.map((key) => {
          const td = document.querySelector(`.sl-exam-plan-cell[data-key="${key}"]`);
          if (!td) return "?";
          const entries = [...td.querySelectorAll(".sl-exam-plan-entry")].map((li) => li.querySelector(".sl-exam-page-link, .sl-exam-page-name")?.textContent ?? li.querySelector("input")?.value ?? "");
          return entries.join("+") || "-";
        }),
      keys
    );
  const write = async (lessons, weeks = []) => {
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(course.id);
      const insert = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, held_by, held_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
      for (const [key, texts] of Object.entries(lessons)) {
        const [date, period] = key.split("|");
        // A trailing `!` marks the entry as held (held-entries).
        texts.split("+").forEach((written, position) => {
          const held = written.endsWith("!");
          const text = held ? written.slice(0, -1) : written;
          insert.run(course.id, date, Number(period), position, text.endsWith(".md") ? text : null, text.endsWith(".md") ? null : text, held ? teacher.username.toLowerCase() : null, held ? "2026-11-16T10:00:00.000Z" : null);
        });
      }
      for (const [monday, text] of weeks) insert.run(course.id, monday, null, 0, null, text);
    } finally {
      db.close();
    }
  };
  /** Drags from the centre of `from` to the centre of `to`, as a pointer does; the source is scrolled into view, the target is near it. */
  async function drag(target, from, to) {
    // The plan redraws after every answer: an element found a moment ago may be replaced, so each is asked anew until it holds still.
    const settled = async (selector, act) => {
      for (let attempt = 0; ; attempt += 1) {
        const element = await target.waitForSelector(selector, { timeout: 10000 });
        const answer = await act(element).catch(() => null);
        if (answer || attempt >= 40) return answer;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    await settled(from, (element) => element.evaluate((node) => (node.scrollIntoView({ block: "center", inline: "center" }), true)));
    // A target further away than half the frame: the middle between source and target into the frame's middle, so both can be reached.
    await target.evaluate(
      (source, selector) => {
        const node = document.querySelector(selector);
        const box = node?.getBoundingClientRect();
        if (!box || node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))) return;
        const start = document.querySelector(source).getBoundingClientRect();
        const frame = node.closest(".sl-exam-scroll") ?? document.scrollingElement;
        const visible = frame === document.scrollingElement ? { top: 0, bottom: innerHeight } : frame.getBoundingClientRect();
        frame.scrollTop += (start.top + box.bottom) / 2 - (visible.top + visible.bottom) / 2;
      },
      from,
      to
    );
    const centre = async (selector) => {
      const box = await settled(selector, (element) => element.boundingBox());
      return [box.x + box.width / 2, box.y + box.height / 2];
    };
    const [x1, y1] = await centre(from);
    const [x2, y2] = await centre(to);
    await target.mouse.move(x1, y1);
    await target.mouse.down();
    await target.mouse.move(x2, y2, { steps: 8 });
    await target.mouse.up();
  }
  const undoLast = async (target) => {
    await target.waitForSelector(".sl-exam-undo-notice:last-child .sl-exam-undo", { timeout: 10000 });
    await click(target, ".sl-exam-undo-notice:last-child .sl-exam-undo");
  };
  const search = (target, text) =>
    target.$eval(
      "dialog[open] .sl-exam-picker-search",
      (field, value) => {
        field.value = value;
        field.dispatchEvent(new Event("input"));
      },
      text
    );
  const openPlan = (target, query = "") => openPage(target, `/exam/courses/${course.id}/plan${query}`, ".sl-exam-plan-grid");

  before(async () => {
    teacher = await sharedSession("teacher");
    page = teacher.page;
    await page.emulateTimezone("Europe/Vienna");
    if ((await fetchAs(teacher, "/exam/api/me")).json.periods.length === 0) {
      await restartApplication({ env: { SCHOOL_PERIODS: periodList } });
      await reauthenticate(teacher);
    }
    admin = await sharedSession("admin");
    await reauthenticate(admin);
    student = await sharedSession("student");
    await reauthenticate(student);
    ({ year } = await examFixture(teacher));
    const made = await createClassFor(teacher, year.id, { name: "8XPL", students: [student.username] });
    assert.equal(made.status, 200, JSON.stringify(made.json));
    klass = made.json;
    course = (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject: "WMC", language: "en" } })).json;
    await setOwnLessons(teacher, course.id, [{ weekday: 1, period: 1 }, { weekday: 1, period: 4, label: "POSE" }]);
    for (const [query, body] of [
      [`class=${klass.id}`, { from: "2026-12-24", to: "2027-01-06", off: true, label: "Christmas break" }],
      [`course=${course.id}`, { from: "2027-01-11", fromPeriod: 4, toPeriod: 4, off: true, label: "Conference" }],
    ]) {
      const answer = await fetchAs(teacher, `/exam/api/calendar?${query}`, { method: "PUT", body });
      assert.equal(answer.status, 200, JSON.stringify(answer.json));
    }
    const { db } = openDatabase(run.databasePath);
    try {
      enterLessons(db, course.id, colleague, [{ weekday: 1, period: 5 }], periods);
      // A test over periods 4 and 5 of 2027-01-18, and a homework handed out in the week of 2027-01-25.
      const testId = db.prepare("INSERT INTO test (course_id, name, created_at, updated_at, kind) VALUES (?, 'Panache Test', 'x', 'x', 'online') RETURNING id").get(course.id).id;
      db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 3000, 'x')").run(testId, new Date(viennaInstant("2027-01-18", "11:00")).toISOString(), new Date(viennaInstant("2027-01-18", "12:30")).toISOString());
      const homework = createColumn(db, course.id, { kind: "homework", name: "Panache HW", date: "2027-02-01" });
      db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-09-07')").run(homework.id, pages.homework);
    } finally {
      db.close();
    }
  });

  after(async () => {
    if (!klass) return;
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(course.id);
      db.prepare("DELETE FROM sitting WHERE test_id IN (SELECT id FROM test WHERE course_id = ?)").run(course.id);
      db.prepare("DELETE FROM test WHERE course_id = ?").run(course.id);
      db.prepare("DELETE FROM homework_handout WHERE assessment_id IN (SELECT id FROM assessment WHERE course_id = ?)").run(course.id);
      db.prepare("DELETE FROM assessment WHERE course_id = ?").run(course.id);
      if (curriculum) db.prepare("DELETE FROM curriculum WHERE id = ?").run(curriculum.id);
    } finally {
      db.close();
    }
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "DELETE" });
    await deleteClassAsAdmin(klass.id);
  });

  test("a curriculum: created, three pages at once, an item dragged into another block, reordered by keyboard, a block removed and back, a dead item, deleted while in use", async () => {
    await openPage(page, "/exam/curricula", ".sl-exam-curricula");
    await page.type(".sl-exam-curricula-name", "WMC Plan 8XPL");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-curricula-create button[type=submit]")]);
    await page.waitForSelector(".sl-exam-curriculum .sl-exam-curriculum-name", { timeout: 10000 });
    curriculum = { id: Number(new URL(page.url()).pathname.split("/").pop()) };
    for (const title of ["Second", "Third"]) {
      await page.type('.sl-exam-semester[data-semester="1"] .sl-exam-block-new', title);
      await page.keyboard.press("Enter");
      await page.waitForFunction((wanted) => [...document.querySelectorAll(".sl-exam-block-title")].some((field) => field.value === wanted), { timeout: 10000 }, title);
    }
    const blocks = await page.$$eval(".sl-exam-block", (sections) => sections.map((section) => Number(section.dataset.block)));
    assert.equal(blocks.length, 2);

    // Three pages at once, ticked in another order than the tree's: they come in the tree's.
    await click(page, `.sl-exam-block[data-block="${blocks[0]}"] .sl-exam-add-pages`);
    await page.waitForSelector("dialog[open].sl-exam-picker-multiple", { timeout: 10000 });
    for (const [query, path] of [["Panache (EXE)", pages.panache], ["Queries (PRES)", pages.queries], ["Basics (PRES)", pages.basics]]) {
      await search(page, query);
      await click(page, `dialog[open] input[data-path="${path}"]`);
    }
    assert.match(await page.$eval("dialog[open] .sl-exam-picker-add", (button) => button.textContent), /3 pages/);
    await click(page, "dialog[open] .sl-exam-picker-add");
    const names = (block) => page.$$eval(`.sl-exam-block[data-block="${block}"] .sl-exam-item`, (items) => items.map((item) => item.querySelector(".sl-exam-page-link, .sl-exam-page-name")?.textContent ?? item.querySelector("input")?.value ?? "—"));
    assert.deepEqual(await eventually(() => names(blocks[0]), (list) => list.length === 3), ["Basics", "Queries", "Panache"]);
    assert.deepEqual(await page.$$eval(`.sl-exam-block[data-block="${blocks[0]}"] .sl-exam-item .sl-exam-kind`, (kinds) => kinds.map((kind) => kind.textContent)), ["PRES", "PRES", "EXE"]);

    // Dragged into the other block, then reordered by keyboard with the focus kept on the handle.
    const items = await page.$$eval(`.sl-exam-block[data-block="${blocks[0]}"] .sl-exam-item`, (list) => list.map((item) => Number(item.dataset.item)));
    await drag(page, `.sl-exam-item[data-item="${items[2]}"] .sl-exam-item-handle`, `.sl-exam-block[data-block="${blocks[1]}"] .sl-exam-items`);
    assert.deepEqual(await eventually(() => names(blocks[1]), ["Panache"]), ["Panache"]);
    assert.deepEqual(await names(blocks[0]), ["Basics", "Queries"]);
    await page.focus(`.sl-exam-item[data-item="${items[1]}"] .sl-exam-item-handle`);
    await page.keyboard.down("Alt");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.up("Alt");
    assert.deepEqual(await eventually(() => names(blocks[0]), ["Queries", "Basics"]), ["Queries", "Basics"]);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus), `item-${items[1]}`, "the focus stays on the handle");

    // A block removed by mistake comes back with its item.
    await click(page, `.sl-exam-block[data-block="${blocks[1]}"] .sl-exam-menu-button`);
    await click(page, '.sl-exam-menu-item[data-item="remove"]');
    await page.waitForFunction((id) => !document.querySelector(`.sl-exam-block[data-block="${id}"]`), { timeout: 10000 }, blocks[1]);
    await undoLast(page);
    assert.deepEqual(await eventually(() => page.$(`.sl-exam-block[data-block="${blocks[1]}"]`).then((found) => (found ? names(blocks[1]) : [])), ["Panache"]), ["Panache"]);

    // A page that is gone: marked dead with its stored path, the others linked.
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, 2, 'page', ?)").run(blocks[0], `${folder}/(09) Gone (PRES).md`);
    } finally {
      db.close();
    }
    await openPage(page, `/exam/curricula/${curriculum.id}`, ".sl-exam-curriculum .sl-exam-item");
    assert.equal(await page.$eval(".sl-exam-item.is-dead .sl-exam-dead-path", (code) => code.textContent), `${folder}/(09) Gone (PRES).md`);
    assert.equal(await page.$$eval(".sl-exam-item:not(.is-dead) .sl-exam-page-link", (links) => links.length), 3);

    // Deleting while a course uses it: asked with the number of courses, then gone, the course without one.
    const chosen = await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: curriculum.id } });
    assert.equal(chosen.status, 200, JSON.stringify(chosen.json));
    await openPage(page, `/exam/curricula/${curriculum.id}`, ".sl-exam-curriculum-head");
    await click(page, ".sl-exam-curriculum-head .sl-exam-menu-button");
    await click(page, '.sl-exam-menu-item[data-item="delete"]');
    assert.match(await page.$eval(".sl-exam-menu-question", (question) => question.textContent), /1 course uses it/);
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-menu-confirm")]);
    assert.equal(new URL(page.url()).pathname, "/exam/curricula");
    assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.curriculum, null);
    curriculum = null;
  });

  test("the picker (corpus-picker): kind tags in the curriculum's colours, TOPICS opened the first time, the folder last added from opened next, a moved folder falling back, cancel remembering nothing", async () => {
    const made = (await fetchAs(teacher, "/exam/api/curricula", { method: "POST", body: { name: "Picker" } })).json;
    try {
      await fetchAs(teacher, `/exam/api/curricula/${made.id}/blocks`, { method: "POST", body: { semester: 1, title: "Only" } });
      await openPage(page, `/exam/curricula/${made.id}`, ".sl-exam-block .sl-exam-add-pages");
      const key = "safelearn.picker.folder";
      await page.evaluate((name) => window.localStorage.removeItem(name), key);
      // A corpus with TOPICS at its top: the demo corpus has none, so the list the picker loads gains one file.
      const withTopics = (on) =>
        page.evaluate((wanted) => {
          window.__plainFetch ??= window.fetch;
          if (!wanted) {
            window.fetch = window.__plainFetch;
            return;
          }
          window.fetch = async (input, init) => {
            const answer = await window.__plainFetch(input, init);
            if (!String(typeof input === "string" ? input : input.url).includes("/corpus-files")) return answer;
            const list = await answer.json();
            list.files.push({ path: "TOPICS/WMC 4/(04) JPA/(04) Queries (PRES).md", folder: "TOPICS/WMC 4/(04) JPA", name: "(04) Queries (PRES).md", materialKind: "PRES", label: "(04) Queries" });
            return new Response(JSON.stringify(list), { status: 200, headers: { "content-type": "application/json" } });
          };
        }, on);
      const openPicker = async () => {
        await click(page, ".sl-exam-block .sl-exam-add-pages");
        await page.waitForSelector("dialog[open].sl-exam-picker-multiple input[data-path]", { timeout: 10000 });
      };
      /** The folders open in the picker, by their path. */
      const openFolders = () =>
        page.$$eval("dialog[open] .sl-exam-picker-folder > details[open]", (all) =>
          all.map((details) => {
            const names = [];
            for (let node = details; node; node = node.parentElement?.closest(".sl-exam-picker-folder > details")) names.unshift(node.querySelector(":scope > summary").textContent);
            return names.join("/");
          })
        );
      const cancel = async () => {
        await click(page, "dialog[open] .sl-exam-dialog-cancel");
        await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 5000 });
      };

      // The first time, on a corpus with TOPICS: TOPICS alone is open. Tags carry the kind's colour and the label drops its suffix.
      await withTopics(true);
      await openPicker();
      assert.deepEqual(await openFolders(), ["TOPICS"]);
      const row = await page.$eval(`dialog[open] input[data-path="${pages.basics}"]`, (input) => {
        const label = input.closest("label");
        const tag = label.querySelector(".sl-exam-kind");
        return { kind: tag?.dataset.kind, text: tag?.textContent, title: tag?.title, label: label.querySelector(".sl-exam-picker-label").textContent };
      });
      assert.equal(row.kind, "PRES");
      assert.equal(row.text, "PRES");
      assert.ok(row.title.length > 0, "the tag names the kind for assistive technology");
      assert.equal(row.label, "(01) Basics");
      assert.equal(await page.$eval(`dialog[open] input[data-path="${pages.info}"]`, (input) => input.closest("label").querySelector(".sl-exam-kind")), null, "a page without a kind has no tag");
      // Searching for a kind still matches the whole file name.
      await search(page, "panache (exe)");
      assert.ok(await page.$(`dialog[open] input[data-path="${pages.panache}"]`));
      await search(page, "");
      assert.deepEqual(await openFolders(), ["TOPICS"], "clearing the search shows the tree as it opened");
      await cancel();
      assert.equal(await page.evaluate((name) => window.localStorage.getItem(name), key), null, "cancel remembers nothing");

      // A corpus without TOPICS: every folder closed, as before.
      await withTopics(false);
      await openPicker();
      assert.deepEqual(await openFolders(), []);
      await search(page, "Panache (EXE)");
      await click(page, `dialog[open] input[data-path="${pages.panache}"]`);
      await click(page, "dialog[open] .sl-exam-picker-add");
      await page.waitForFunction(() => !document.querySelector("dialog[open]"), { timeout: 10000 });
      assert.equal(await page.evaluate((name) => window.localStorage.getItem(name), key), folder);

      // The next picker opens where the last page was added from.
      await eventually(() => page.$$eval(".sl-exam-block .sl-exam-item", (items) => items.length), (count) => count === 1);
      await openPicker();
      assert.deepEqual((await openFolders()).sort(), ["navigation-tests", folder].sort());
      // The tag's colour is the curriculum's own; on the curriculum's brick it lets the brick show through (planning-bricks).
      const colours = await page.evaluate((path) => {
        const tag = (element) => getComputedStyle(element);
        const picker = tag(document.querySelector(`dialog[open] input[data-path="${CSS.escape(path)}"]`).closest("label").querySelector(".sl-exam-kind"));
        const brick = tag(document.querySelector(".sl-exam-block .sl-exam-item .sl-exam-kind"));
        return [picker.getPropertyValue("--sl-exam-kind-fill").trim(), brick.getPropertyValue("--sl-exam-kind-tag").trim(), picker.backgroundColor, brick.backgroundColor];
      }, pages.panache);
      assert.equal(colours[0], colours[1]);
      assert.notEqual(colours[2], "rgba(0, 0, 0, 0)");
      assert.match(colours[3], /\/ 0\.65\)$/, "translucent on the brick");
      await cancel();

      // A remembered folder that is gone: TOPICS when there is one.
      await page.evaluate((name) => window.localStorage.setItem(name, "TOPICS/WMC 4/(04) Gone"), key);
      await withTopics(true);
      await openPicker();
      assert.deepEqual(await openFolders(), ["TOPICS"]);
      await cancel();
      await withTopics(false);
    } finally {
      await page.evaluate(() => window.localStorage.removeItem("safelearn.picker.folder")).catch(() => {});
      const { db } = openDatabase(run.databasePath);
      try {
        db.prepare("DELETE FROM curriculum WHERE id = ?").run(made.id);
      } finally {
        db.close();
      }
    }
  });

  test("the grid: columns and weeks, the Christmas band, a cancelled cell, a test over two lessons, homework in Info, the current week in view", async () => {
    await write({ "2027-01-11|4": "Kept on the conference" });
    await openPlan(page);
    assert.deepEqual(
      await page.$$eval(".sl-exam-plan-column-head", (heads) => heads.map((head) => head.querySelector(".sl-exam-plan-column-title").textContent)),
      ["WMC", "POSE", "WMC"]
    );
    assert.match(await page.$eval('.sl-exam-plan-column-head:nth-child(4) .sl-exam-plan-column-teachers', (span) => span.textContent), new RegExp(colleague));
    const mondays = await page.$$eval(".sl-exam-plan-week", (rows) => rows.map((row) => row.dataset.monday));
    assert.equal(mondays[0], year.startsOn);
    assert.deepEqual(await page.$$eval(".sl-exam-plan-semester th", (heads) => heads.map((head) => head.textContent)), ["First semester", "Second semester"]);
    assert.match(await page.$eval('.sl-exam-plan-week[data-monday="2026-12-28"] .sl-exam-plan-band', (band) => band.textContent), /Christmas break/);
    const conference = await page.$eval(cell("2027-01-11", 4), (td) => ({
      cancelled: td.classList.contains("is-cancelled"),
      text: [td.textContent, ...[...td.querySelectorAll("input")].map((field) => field.value)].join(" "),
      label: td.getAttribute("aria-label"),
    }));
    assert.ok(conference.cancelled && /Conference/.test(conference.text) && /cancelled: Conference/.test(conference.label), JSON.stringify(conference));
    assert.match(conference.text, /Kept on the conference/, "content of a cancelled lesson stays visible");
    assert.match(await page.$eval(".sl-exam-plan-cancelled-notice", (p) => p.textContent), /1 cancelled lesson holds content/);
    assert.deepEqual(
      await page.$$eval('.sl-exam-plan-week[data-monday="2027-01-18"] .sl-exam-plan-cell', (cells) => cells.map((td) => td.querySelectorAll(".sl-exam-plan-sitting").length)),
      [0, 1, 1]
    );
    // The homework as a due brick in the last lesson on its date, not in Info (lesson-log-tasks).
    assert.match(await page.$eval(`${cell("2027-02-01", 5)} .sl-exam-plan-task[data-role="due"]`, (li) => li.textContent), /Due.*Panache HW/);
    assert.doesNotMatch(await page.$eval('.sl-exam-plan-week[data-monday="2027-02-01"] .sl-exam-plan-info', (td) => td.textContent), /Panache HW/);
    const today = viennaLocal(new Date().toISOString()).date;
    if (today >= year.startsOn && today <= year.endsOn) {
      const current = await page.$eval(".sl-exam-plan-week.is-current", (row) => row.dataset.monday);
      const monday = new Date(`${today}T00:00:00Z`);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      assert.equal(current, monday.toISOString().slice(0, 10));
      await page.waitForFunction(() => {
        const box = document.querySelector(".sl-exam-plan-week.is-current").getBoundingClientRect();
        const frame = document.querySelector(".sl-exam-plan-scroll").getBoundingClientRect();
        return box.top >= frame.top && box.bottom <= frame.bottom;
      }, { timeout: 5000 });
    }

    // Without lessons: no grid, the way to enter them.
    const empty = (await fetchAs(teacher, `/exam/api/classes/${klass.id}/courses`, { method: "POST", body: { subject: "DBI", language: "en" } })).json;
    try {
      await openPage(page, `/exam/courses/${empty.id}/plan`, ".sl-exam-plan .sl-exam-empty");
      assert.equal(await page.$(".sl-exam-plan-grid"), null);
      assert.match(await page.$eval(".sl-exam-plan", (root) => root.textContent), /no weekly lessons yet/);
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${empty.id}`, { method: "DELETE" });
    }
  });

  test("filling: three clicks fill three lessons and tick three items, Shift keeps the choice, the choice crosses the holidays, a note survives a reload, removing with Undo, a week's note", async () => {
    await write({});
    const set = await fetchAs(teacher, "/exam/api/curricula", { method: "POST", body: { name: "WMC Fill 8XPL" } });
    curriculum = set.json;
    const block = (await fetchAs(teacher, `/exam/api/curricula/${curriculum.id}/blocks`, { method: "POST", body: { semester: 2, title: "Second" } })).json.blocks[0];
    const filled = await fetchAs(teacher, `/exam/api/curriculum-blocks/${block.id}/items`, { method: "POST", body: { items: [pages.basics, pages.queries, pages.panache, pages.tech].map((path) => ({ kind: "page", path })) } });
    const itemIds = filled.json.blocks[0].items.map((item) => item.id);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: curriculum.id } });
    await openPlan(page);
    await page.waitForSelector(".sl-exam-plan-panel-add", { timeout: 10000 });
    const chosen = () => page.$eval(".sl-exam-plan-cell.is-chosen", (td) => td.dataset.key);

    await click(page, cell("2027-02-22", 1));
    assert.equal(await chosen(), "2027-02-22|1");
    for (const id of itemIds.slice(0, 3)) {
      const before = await chosen();
      await click(page, `.sl-exam-plan-panel-add[data-item="${id}"]`);
      await eventually(chosen, (key) => key !== before);
    }
    assert.deepEqual(await contents("2027-02-22|1", "2027-02-22|4", "2027-02-22|5"), ["Basics", "Queries", "Panache"]);
    assert.equal(await chosen(), "2027-03-01|1");
    assert.equal(await page.$$eval(".sl-exam-plan-panel-item.is-ticked", (ticked) => ticked.length), 3);

    // Shift keeps the choice; the next plain click moves on.
    await page.keyboard.down("Shift");
    await click(page, `.sl-exam-plan-panel-add[data-item="${itemIds[3]}"]`);
    await page.keyboard.up("Shift");
    await eventually(() => contents("2027-03-01|1"), ["Panache"]);
    assert.equal(await chosen(), "2027-03-01|1");
    await click(page, `.sl-exam-plan-panel-add[data-item="${itemIds[0]}"]`);
    await eventually(chosen, "2027-03-01|4");
    assert.deepEqual(await contents("2027-03-01|1"), ["Panache+Basics"]);

    // The last lesson before the break: the choice goes to the first empty one after it.
    await click(page, cell("2026-12-21", 5));
    await click(page, `.sl-exam-plan-panel-add[data-item="${itemIds[1]}"]`);
    assert.equal(await eventually(chosen, "2027-01-11|1"), "2027-01-11|1");

    // A note that survives a reload.
    const entry = await page.$eval(`${cell("2027-02-22", 1)} .sl-exam-plan-entry`, (li) => li.dataset.entry);
    await page.type(`.sl-exam-plan-entry[data-entry="${entry}"] .sl-exam-plan-note-field`, "up to Inheritance");
    await page.keyboard.press("Tab");
    const noteOf = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/plan`)).json.weeks.flatMap((week) => week.lessons.filter(Boolean)).flatMap((lesson) => lesson.entries).find((item) => String(item.id) === entry)?.note;
    assert.equal(await eventually(noteOf, "up to Inheritance"), "up to Inheritance");
    await openPlan(page);
    assert.equal(await page.$eval(`.sl-exam-plan-entry[data-entry="${entry}"] .sl-exam-plan-note-field`, (field) => field.value), "up to Inheritance");

    // Removing, and Undo puts it back with its note.
    await click(page, `.sl-exam-plan-entry[data-entry="${entry}"] .sl-exam-menu-button`);
    await click(page, '.sl-exam-menu-item[data-item="remove"]');
    await eventually(() => contents("2027-02-22|1"), ["-"]);
    await undoLast(page);
    assert.deepEqual(await eventually(() => contents("2027-02-22|1"), ["Basics"]), ["Basics"]);
    await page.waitForSelector(`.sl-exam-plan-entry[data-entry="${entry}"]`, { timeout: 10000 });
    assert.equal(await page.$eval(`.sl-exam-plan-entry[data-entry="${entry}"] .sl-exam-plan-note-field`, (field) => field.value), "up to Inheritance");

    // A week's note below what was derived.
    await page.type('.sl-exam-plan-week[data-monday="2027-02-01"] .sl-exam-plan-week-note-new', "End of grade entry: 5 Feb");
    await page.keyboard.press("Enter");
    await page.waitForSelector('.sl-exam-plan-week[data-monday="2027-02-01"] .sl-exam-plan-week-note-field', { timeout: 10000 });
    assert.equal(await page.$eval('.sl-exam-plan-week[data-monday="2027-02-01"] .sl-exam-plan-week-note-field', (field) => field.value), "End of grade entry: 5 Feb");
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
    await fetchAs(teacher, `/exam/api/curricula/${curriculum.id}`, { method: "DELETE" });
    curriculum = null;
  });

  test("moving: an entry dragged, a lesson within its column and across columns, a week by keyboard, a held entry staying, push and pull, a cancelled lesson's content pushed on, Undo, an orphan put back", async () => {
    await write({ "2027-03-01|1": "A", "2027-03-08|1": "B", "2027-03-15|1": "C", "2027-03-01|4": "P", "2027-03-01|5": "Q" });
    await openPlan(page);

    // An entry into another lesson.
    const a = await page.$eval(`${cell("2027-03-01", 1)} .sl-exam-plan-entry`, (li) => li.dataset.entry);
    await drag(page, `.sl-exam-plan-entry[data-entry="${a}"] .sl-exam-plan-entry-handle`, cell("2027-03-08", 4));
    assert.deepEqual(await eventually(() => shown("2027-03-01|1", "2027-03-08|4"), ["-", "A"]), ["-", "A"]);
    await undoLast(page);
    assert.deepEqual(await eventually(() => shown("2027-03-01|1", "2027-03-08|4"), ["A", "-"]), ["A", "-"]);

    // A lesson within its column: the lessons between take their neighbour's.
    await page.waitForSelector(`${cell("2027-03-01", 1)} .sl-exam-plan-lesson-handle`, { timeout: 10000 });
    await drag(page, `${cell("2027-03-01", 1)} .sl-exam-plan-lesson-handle`, cell("2027-03-15", 1));
    assert.deepEqual(await eventually(() => shown("2027-03-01|1", "2027-03-08|1", "2027-03-15|1"), ["B", "C", "A"]), ["B", "C", "A"]);
    // Across columns of one week.
    await drag(page, `${cell("2027-03-01", 5)} .sl-exam-plan-lesson-handle`, cell("2027-03-01", 1));
    assert.deepEqual(await eventually(() => shown("2027-03-01|1", "2027-03-01|4", "2027-03-01|5"), ["Q", "B", "P"]), ["Q", "B", "P"]);

    // A week by keyboard: the week of 2027-03-08 to the place of the next.
    await page.focus('.sl-exam-plan-week[data-monday="2027-03-08"] .sl-exam-plan-week-handle');
    await page.keyboard.down("Alt");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.up("Alt");
    assert.deepEqual(await eventually(() => shown("2027-03-08|1", "2027-03-15|1"), ["A", "C"]), ["A", "C"]);
    await page.waitForFunction(() => document.activeElement?.dataset.focus === "week-2027-03-15", { timeout: 10000 });

    // A held entry stays in its lesson while the entries that are not held move around it (held-entries).
    // November: Monday 2 November is All Souls' Day, the four after it lessons.
    await write({ "2026-11-09|1": "W", "2026-11-16|1": "T!+X", "2026-11-23|1": "Y", "2026-11-30|1": "Z" });
    await openPlan(page, "?week=2026-11-09");
    assert.deepEqual(
      await page.$$eval(`${cell("2026-11-16", 1)} .sl-exam-plan-entry`, (items) => items.map((li) => Boolean(li.querySelector(".sl-exam-plan-entry-held")))),
      [true, false],
      "the held entry's ✓, the other without"
    );
    assert.equal(await page.$eval(cell("2026-11-16", 1), (td) => td.classList.contains("is-held")), false, "the cell carries no held mark");
    await drag(page, `${cell("2026-11-09", 1)} .sl-exam-plan-lesson-handle`, cell("2026-11-30", 1));
    assert.deepEqual(await eventually(() => shown("2026-11-09|1", "2026-11-16|1", "2026-11-23|1", "2026-11-30|1"), ["X", "T+Y", "Z", "W"]), ["X", "T+Y", "Z", "W"]);

    // Push in a column, then pull back: as before.
    await write({ "2027-04-12|1": "A", "2027-04-19|1": "B", "2027-04-12|4": "P" });
    await openPlan(page, "?week=2027-04-12");
    await click(page, `${cell("2027-04-12", 1)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="push-column"]');
    assert.deepEqual(await eventually(() => shown("2027-04-12|1", "2027-04-19|1", "2027-04-26|1", "2027-04-12|4"), ["-", "A", "B", "P"]), ["-", "A", "B", "P"]);
    await click(page, `${cell("2027-04-12", 1)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="pull-column"]');
    assert.deepEqual(await eventually(() => shown("2027-04-12|1", "2027-04-19|1", "2027-04-26|1"), ["A", "B", "-"]), ["A", "B", "-"]);
    // Across all columns.
    await click(page, `${cell("2027-04-12", 4)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="push-all"]');
    const allColumns = () => shown("2027-04-12|4", "2027-04-12|5", "2027-04-19|1", "2027-04-19|4");
    assert.deepEqual(await eventually(allColumns, ["-", "P", "-", "B"]), ["-", "P", "-", "B"]);
    await undoLast(page);
    assert.deepEqual(await eventually(allColumns, ["P", "-", "B", "-"]), ["P", "-", "B", "-"]);

    // Content on the cancelled conference lesson is pushed on from it.
    await write({ "2027-01-11|4": "K", "2027-01-18|4": "L" });
    await openPlan(page, "?week=2027-01-11");
    await click(page, `${cell("2027-01-11", 4)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="push-column"]');
    assert.deepEqual(await eventually(() => shown("2027-01-11|4", "2027-01-18|4", "2027-01-25|4"), ["-", "K", "L"]), ["-", "K", "L"]);

    // An entry without a lesson: listed above the grid, and dragged back into a cell.
    await write({ "2027-01-25|3": "Orphan" });
    await openPlan(page, "?week=2027-01-25");
    const orphan = await page.$eval(".sl-exam-plan-orphan", (li) => li.dataset.entry);
    await drag(page, `.sl-exam-plan-orphan[data-entry="${orphan}"] .sl-exam-plan-entry-handle`, cell("2027-01-25", 5));
    assert.deepEqual(await eventually(() => shown("2027-01-25|5"), ["Orphan"]), ["Orphan"]);
    await page.waitForFunction(() => !document.querySelector(".sl-exam-plan-orphans"), { timeout: 10000 });
  });

  test("held entries (held-entries): marked from the entry's menu and kept after a reload, a push leaves it and moves the rest, Reached up to with both texts, the students' page with the texts and no ✓", async () => {
    await write({ "2026-11-09|1": "A+B", "2026-11-16|1": "C", "2026-11-09|4": "P" });
    await openPlan(page, "?week=2026-11-09");
    const idOf = (text) => page.$$eval(`${cell("2026-11-09", 1)} .sl-exam-plan-entry`, (items, wanted) => items.find((li) => li.querySelector("input")?.value === wanted)?.dataset.entry, text);
    const a = await idOf("A");
    await click(page, `.sl-exam-plan-entry[data-entry="${a}"] button.sl-exam-plan-entry-menu`);
    await click(page, '.sl-exam-menu-item[data-item="held"]');
    await page.waitForSelector(`.sl-exam-plan-entry[data-entry="${a}"] .sl-exam-plan-entry-held`, { timeout: 10000 });
    await openPlan(page, "?week=2026-11-09");
    assert.ok(await page.$(`.sl-exam-plan-entry[data-entry="${a}"] .sl-exam-plan-entry-held`), "still held after a reload");
    assert.equal(await page.$eval(`.sl-exam-plan-entry[data-entry="${a}"] .sl-exam-plan-entry-held`, (mark) => mark.textContent.includes("Held")), true, "its word for assistive technology");

    // A push from its lesson leaves it and moves the rest.
    await click(page, `${cell("2026-11-09", 1)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="push-column"]');
    assert.deepEqual(await eventually(() => shown("2026-11-09|1", "2026-11-16|1", "2026-11-23|1"), ["A", "B", "C"]), ["A", "B", "C"]);

    // Reached up to Kapitel 4 on P: held, "up to" on it, its continuation in the teacher's next lesson with "from".
    const p = await page.$eval(`${cell("2026-11-09", 4)} .sl-exam-plan-entry`, (li) => li.dataset.entry);
    await click(page, `.sl-exam-plan-entry[data-entry="${p}"] button.sl-exam-plan-entry-menu`);
    await click(page, '.sl-exam-menu-item[data-item="reached"]');
    await page.waitForSelector("dialog[open].sl-exam-plan-reached-dialog .sl-exam-plan-reached-field", { timeout: 10000 });
    await page.type("dialog[open] .sl-exam-plan-reached-field", "Kapitel 4");
    await click(page, "dialog[open] .sl-exam-plan-reached-confirm");
    await page.waitForSelector(`.sl-exam-plan-entry[data-entry="${p}"] .sl-exam-plan-reached-to-field`, { timeout: 10000 });
    assert.equal(await page.$eval(`.sl-exam-plan-entry[data-entry="${p}"] .sl-exam-plan-reached-to-field`, (field) => field.value), "Kapitel 4");
    assert.ok(await page.$(`.sl-exam-plan-entry[data-entry="${p}"] .sl-exam-plan-entry-held`));
    assert.equal(await page.$eval(`${cell("2026-11-16", 1)} .sl-exam-plan-continued-from-field`, (field) => field.value), "Kapitel 4", "the continuation in the teacher's next lesson");

    // The students' page: both texts, no ✓ and no word "Held".
    await openPage(student.page, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan.is-student .sl-exam-plan-grid");
    assert.match(await student.page.$eval(cell("2026-11-09", 4), (td) => td.textContent), /up to: Kapitel 4/);
    assert.match(await student.page.$eval(cell("2026-11-16", 1), (td) => td.textContent), /from: Kapitel 4/);
    assert.equal(await student.page.$$eval(".sl-exam-plan-entry-held", (found) => found.length), 0);
    assert.doesNotMatch(await student.page.$eval(cell("2026-11-09", 1), (td) => td.textContent), /Held/);
  });

  test("students: the year read-only, a page they may not read without a link, the homework's handout, the info page or nothing, another class not found, the link on /exam/my", async () => {
    await write({ "2027-02-22|1": `${pages.queries}+${pages.teachers}` });
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { infoPage: pages.info } });
    const target = student.page;
    await openPage(target, "/exam/my", ".sl-exam-my-plans");
    assert.ok(await target.$(`.sl-exam-my-plan-link[href="/exam/my/courses/${course.id}/plan"]`));
    await openPage(target, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan.is-student .sl-exam-plan-grid");
    assert.equal(await target.$$eval(".sl-exam-plan input, .sl-exam-plan .sl-exam-drag-handle, .sl-exam-plan .sl-exam-menu-button, .sl-exam-plan-panel", (found) => found.length), 0);
    const lesson = await target.$eval(cell("2027-02-22", 1), (td) => [...td.querySelectorAll(".sl-exam-plan-entry")].map((li) => [li.textContent.trim(), li.querySelector("a")?.getAttribute("href") ?? null]));
    assert.ok(lesson[0][1]?.startsWith("/md/navigation-tests/"), JSON.stringify(lesson));
    assert.equal(lesson[1][1], null, "a teachers' page without a link");
    assert.match(await target.$eval(cell("2026-09-07", 1), (td) => td.innerHTML), /\/exam\/my\/homework\/\d+\/handout/, "the handout on its hand-out brick");
    assert.ok(await target.$(`section.sl-exam-plan-info[data-info-page="${pages.info}"]`), "the info page below the grid");
    // The teachers' preview from the lesson log: the same grid, links and info page as the student's.
    await openPage(teacher.page, `/exam/courses/${course.id}/plan`, ".sl-exam-plan-grid");
    await click(teacher.page, ".sl-exam-plan-student-view a");
    await teacher.page.waitForSelector(".sl-exam-plan.is-student .sl-exam-plan-grid", { timeout: 15000 });
    assert.ok(teacher.page.url().endsWith(`/exam/courses/${course.id}/plan/student-view`));
    assert.ok(await teacher.page.$(".sl-exam-plan-preview-note"));
    assert.equal(await teacher.page.$$eval(".sl-exam-plan input, .sl-exam-plan .sl-exam-drag-handle, .sl-exam-plan .sl-exam-menu-button, .sl-exam-plan-panel", (found) => found.length), 0);
    const previewed = await teacher.page.$eval(cell("2027-02-22", 1), (td) => [...td.querySelectorAll(".sl-exam-plan-entry")].map((li) => li.querySelector("a")?.getAttribute("href") ?? null));
    assert.deepEqual(previewed, lesson.map(([, href]) => href), "linked as for the student");
    assert.ok(await teacher.page.$(`section.sl-exam-plan-info[data-info-page="${pages.info}"]`), "the info page in the preview");
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { infoPage: pages.hidden } });
    await openPage(target, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan-grid");
    assert.equal(await target.$("section.sl-exam-plan-info"), null, "a page the student may not read: nothing");
    const { gbClass } = await examFixture(teacher);
    const otherCourse = (await fetchAs(teacher, `/exam/api/classes/${gbClass.id}`)).json.courses[0];
    const { db } = openDatabase(run.databasePath);
    try {
      db.prepare("UPDATE roster_entry SET left_at = 'x' WHERE class_id = ? AND username = ?").run(gbClass.id, student.username.toLowerCase());
      assert.equal((await fetchAs(student, `/exam/api/my/courses/${otherCourse.id}/plan`)).status, 404, "a class the student is not on");
    } finally {
      db.prepare("UPDATE roster_entry SET left_at = NULL WHERE class_id = ? AND username = ?").run(gbClass.id, student.username.toLowerCase());
      db.close();
    }
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { infoPage: null } });

    // The class's oral Matura in the student's lesson log (calendar-events); the calendar itself stays a teacher's.
    const matura = await fetchAs(teacher, `/exam/api/calendar/events?class=${klass.id}`, { method: "PUT", body: { from: "2027-03-01", to: "2027-03-03", kind: "matura-oral", on: true } });
    assert.equal(matura.status, 200, JSON.stringify(matura.json));
    try {
      await openPage(target, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan.is-student .sl-exam-plan-grid");
      const info = await target.$eval('.sl-exam-plan-week[data-monday="2027-03-01"] .sl-exam-plan-info .sl-exam-event-line', (line) => [line.dataset.eventKind, line.textContent, line.querySelector("a")]);
      assert.equal(info[0], "matura-oral");
      assert.match(info[1], /^Matura oral01\D03\D2027 – 03\D03\D2027$/);
      assert.equal(info[2], null, "no link to the calendar");
      assert.equal((await fetchAs(student, `/exam/api/calendar?class=${klass.id}`)).status, 403);
    } finally {
      await fetchAs(teacher, `/exam/api/calendar/events?class=${klass.id}`, { method: "PUT", body: { from: "2027-03-01", to: "2027-03-03", kind: "matura-oral", on: false } });
    }
  });

  test("the course page: the curriculum's choice, the info page with the class's readability, the next lesson and nothing planned", async () => {
    await write({});
    const made = (await fetchAs(teacher, "/exam/api/curricula", { method: "POST", body: { name: "WMC Course 8XPL" } })).json;
    curriculum = made;
    await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-course-plan-section");
    await page.select(".sl-exam-course-curriculum", String(made.id));
    assert.deepEqual(await eventually(async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.curriculum, { id: made.id, name: "WMC Course 8XPL", forecasts: [] }), { id: made.id, name: "WMC Course 8XPL", forecasts: [] });

    await click(page, ".sl-exam-info-choose");
    await page.waitForSelector("dialog[open].sl-exam-picker", { timeout: 10000 });
    await search(page, "test-fileperms-teachers");
    await click(page, `dialog[open] .sl-exam-picker-choose[data-path="${pages.teachers}"]`);
    await page.waitForSelector(".sl-exam-info-unreadable", { timeout: 10000 });
    await click(page, ".sl-exam-info-remove");
    await page.waitForFunction(() => /No info page/.test(document.querySelector(".sl-exam-info-page")?.textContent ?? ""), { timeout: 10000 });

    const next = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.nextLesson;
    if (next) {
      assert.match(await page.$eval(".sl-exam-next-lesson", (box) => box.textContent), /Your next lesson.*Nothing planned yet/s);
      await write({ [`${next.date}|${next.period}`]: pages.basics });
      await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-next-lesson");
      assert.match(await page.$eval(".sl-exam-next-lesson", (box) => box.textContent), /Basics/);
      assert.equal(await page.$eval(".sl-exam-next-week", (link) => link.getAttribute("href")), `/exam/courses/${course.id}/plan?week=${next.monday}`);
    }
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
    await fetchAs(teacher, `/exam/api/curricula/${made.id}`, { method: "DELETE" });
    curriculum = null;
  });

  // ------------------------------------------------------------ the forecast (lesson-forecast)

  /** A curriculum of its own with one block of four pages, and its item ids in order. */
  /**
   * Drags the curriculum item `fromId` pixel by pixel at a hand's pace onto
   * `toId` and cancels. The page records every place the slot opens (`marks`,
   * as `<item or list>:<zone>`) and the moves of the slot made while the
   * pointer was not on a brick of the layout shown (`early`). `step` is the
   * pixels per move: 1 a slow hand, more a quick one.
   */
  async function slideBrick(fromId, toId, step = 1) {
    const from = await (await page.$(`.sl-exam-item[data-item="${fromId}"]`)).boundingBox();
    const to = await (await page.$(`.sl-exam-item[data-item="${toId}"]`)).boundingBox();
    // By its grip: a text's field fills the rest of its brick, and a press on a field never drags.
    const grip = await (await page.$(`.sl-exam-item[data-item="${fromId}"] .sl-exam-drag-handle`)).boundingBox();
    const x = grip.x + grip.width / 2;
    const start = Math.round(from.y + from.height / 2);
    const stop = Math.round(to.y > from.y ? to.y + to.height - 2 : to.y + 2);
    await page.mouse.move(x, start);
    // Installed before the press, so it hears every move before the drag does: the layout the reader sees when the pointer moves.
    await page.evaluate(() => {
      const read = () => {
        const marked = document.querySelector(".is-drop-before, .is-drop-after, .is-drop-into");
        if (!marked) return "none";
        const zone = ["before", "after", "into"].find((each) => marked.classList.contains(`is-drop-${each}`));
        return `${marked.dataset.item ?? marked.className.split(" ")[0]}:${zone}`;
      };
      // In a list but on none of its bricks: in a gap or the open slot. A block's head and foot are no list.
      let seen = { y: 0, onBrick: true };
      window.slotSeen = (event) => {
        const y = event.clientY;
        const within = (element) => {
          const box = element.getBoundingClientRect();
          return box.top <= y && y <= box.bottom;
        };
        const inList = [...document.querySelectorAll(".sl-exam-items")].some(within);
        const onBrick = !inList || [...document.querySelectorAll(".sl-exam-item:not(.is-dragged)")].some(within);
        seen = { y, onBrick };
      };
      window.addEventListener("pointermove", window.slotSeen, true);
      window.slotMarks = [];
      window.slotMoves = [];
      window.slotWatch = new MutationObserver(() => {
        const mark = read();
        if (mark === window.slotMarks.at(-1)) return;
        if (window.slotMarks.some((each) => each !== "none")) window.slotMoves.push({ mark, onBrick: seen.onBrick });
        window.slotMarks.push(mark);
      });
      window.slotWatch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class"] });
    });
    await page.mouse.down();
    await page.mouse.move(x, stop, { steps: Math.max(1, Math.round(Math.abs(stop - start) / step)) });
    const { marks, moves } = await page.evaluate(() => {
      window.slotWatch.disconnect();
      window.removeEventListener("pointermove", window.slotSeen, true);
      return { marks: window.slotMarks.filter((mark) => mark !== "none"), moves: window.slotMoves };
    });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    // Moves of the slot while the pointer was in a list's gap or the slot it sees, not on a brick.
    return { marks, early: moves.filter((move) => !move.onBrick).map((move) => move.mark) };
  }

  async function curriculumWithPages(name) {
    const made = (await fetchAs(teacher, "/exam/api/curricula", { method: "POST", body: { name } })).json;
    curriculum = made;
    const { db } = openDatabase(run.databasePath);
    try {
      const block = db.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (?, 1, 0, 'JPA') RETURNING id").get(made.id).id;
      const insert = db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, ?, 'page', ?) RETURNING id");
      const ids = [pages.basics, pages.queries, pages.panache, pages.tech].map((path, position) => insert.get(block, position, path).id);
      return { id: made.id, itemIds: ids };
    } finally {
      db.close();
    }
  }
  /**
   * Replaces the lessons of the forecast `Main` of `curriculumId`, made when
   * missing, with `count` lessons in each semester: lesson 1 the page Basics,
   * each other the text `F<number>`. Answers the forecast's id.
   */
  function forecastOfTexts(curriculumId, count) {
    const { db } = openDatabase(run.databasePath);
    try {
      const forecastId =
        db.prepare("SELECT id FROM forecast WHERE curriculum_id = ? AND name = 'Main'").get(curriculumId)?.id ??
        db.prepare("INSERT INTO forecast (curriculum_id, name) VALUES (?, 'Main') RETURNING id").get(curriculumId).id;
      db.prepare("DELETE FROM forecast_lesson WHERE forecast_id = ?").run(forecastId);
      const lesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?) RETURNING id");
      const entry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, text) VALUES (?, 0, ?)");
      for (const semester of [1, 2]) {
        for (let index = 0; index < count; index += 1) {
          const id = lesson.get(forecastId, semester, index).id;
          if (index === 0) db.prepare("INSERT INTO forecast_entry (lesson_id, position, path) VALUES (?, 0, ?)").run(id, pages.basics);
          else entry.run(id, `F${index + 1}`);
        }
      }
      return forecastId;
    } finally {
      db.close();
    }
  }
  /** The lessons of the course's plan that show the forecast, in order: `{ key, number, text }`. */
  async function ghostLessons() {
    const plan = (await fetchAs(teacher, `/exam/api/courses/${course.id}/plan`)).json;
    return plan.weeks
      .flatMap((week) => week.lessons.filter(Boolean))
      .filter((lesson) => lesson.forecast?.length > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period)
      .map((lesson) => ({ key: `${lesson.date}|${lesson.period}`, number: lesson.forecastLesson.number, text: lesson.forecast.map((entry) => entry.text ?? entry.name).join("+") }));
  }
  /** The forecast's lessons of semester 1 from the API, each as its entries' names and texts joined by `+`, `-` for none. */
  const forecastLessons = async (forecastId) =>
    (await fetchAs(teacher, `/exam/api/forecasts/${forecastId}`)).json.semesters[0].lessons.map((lesson) => lesson.entries.map((entry) => entry.name ?? entry.text).join("+") || "-");
  const forecastCell = (number) => `.sl-exam-forecast-cell[data-number="${number}"]`;
  /** What the ghosts of a lesson on the open plan page say, `-` for none. */
  const ghostsShown = (key) => page.evaluate((wanted) => [...(document.querySelector(`.sl-exam-plan-cell[data-key="${wanted}"]`)?.querySelectorAll(".sl-exam-plan-ghost") ?? [])].map((li) => li.getAttribute("aria-label")).join("+") || "-", key);
  const lessonMenu = async (target, key, item) => {
    const [date, period] = key.split("|");
    await click(target, `${cell(date, Number(period))} button.sl-exam-plan-lesson-menu`);
    await click(target, `.sl-exam-menu-item[data-item="${item}"]`);
  };

  // planning-names-and-tabs: the bar's Planning list for a course with a curriculum, and the names a reader sees.
  test("Planning leads to the course's curriculum, its lesson plan and the lesson log; the headings carry the new names in both languages", async () => {
    const made = (await fetchAs(teacher, "/exam/api/curricula", { method: "POST", body: { name: "WMC Planning 8XPL" } })).json;
    try {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: made.id } });
      // A course that chose no lesson plan: Planning holds Curriculum and Lesson log (several-lesson-plans D5).
      await openPlan(page);
      assert.deepEqual((await readMenus(page)).planning.entries.map((entry) => entry.text), ["Curriculum", "Lesson log"]);
      const forecast = (await fetchAs(teacher, `/exam/api/curricula/${made.id}/forecasts`, { method: "POST", body: { name: "WMC Planning" } })).json;
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { forecastId: forecast.id } });
      await openPlan(page);
      const planning = (await readMenus(page)).planning;
      assert.deepEqual(
        planning.entries.map((entry) => [entry.text, entry.href, entry.selected]),
        [
          ["Curriculum", `/exam/curricula/${made.id}?course=${course.id}`, false],
          ["Lesson plan", `/exam/forecasts/${forecast.id}?course=${course.id}`, false],
          ["Lesson log", `/exam/courses/${course.id}/plan`, true],
        ]
      );
      assert.equal(planning.current, true, "the lesson log marks Planning");
      assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.textContent.trim()), "Lesson log");

      // The pages' own links keep the bar's choice too: lesson log → curriculum → lesson plan → back to the curriculum.
      const follow = async (selector, path) => {
        await page.waitForSelector(selector, { visible: true, timeout: 10000 });
        await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, selector)]);
        await page.waitForSelector(".sl-exam-bar", { visible: true });
        assert.equal(`${new URL(page.url()).pathname}${new URL(page.url()).search}`, `${path}?course=${course.id}`);
        assert.equal((await readBar(page)).course.chosen, "WMC", `${path} keeps the course`);
      };
      await follow(".sl-exam-plan-panel-name a", `/exam/curricula/${made.id}`);
      await follow(".sl-exam-forecast-link", `/exam/forecasts/${forecast.id}`);
      await follow(".sl-exam-plan-back a", `/exam/curricula/${made.id}`);
      await openPlan(page);

      await chooseInMenu(page, "planning", "lesson-plan");
      assert.equal(new URL(page.url()).pathname, `/exam/forecasts/${forecast.id}`);
      await page.waitForSelector(".sl-exam-bar", { visible: true });
      assert.deepEqual([(await readBar(page)).class.chosen, (await readBar(page)).course.chosen], ["8XPL", "WMC"], "the bar still shows the class and the course");
      assert.deepEqual((await readMenus(page)).planning.entries.map((entry) => entry.selected), [false, true, false]);
      assert.deepEqual(await page.evaluate(() => [document.querySelector("#markdown-content h1").textContent.trim(), document.querySelector(".sl-exam-bar-summary-page").textContent]), ["Lesson plan", "Lesson plan"]);

      await setPreferences(teacher, { lang: "de" });
      const headings = [];
      for (const address of [`/exam/curricula/${made.id}?course=${course.id}`, `/exam/forecasts/${forecast.id}?course=${course.id}`, `/exam/courses/${course.id}/plan`]) {
        await openPage(page, address, ".sl-exam-bar");
        headings.push(await page.$eval("#markdown-content h1", (heading) => heading.textContent.trim()));
      }
      assert.deepEqual(headings, ["Lehrplan", "Stoffplanung", "Lehrstoff"]);
      assert.deepEqual(
        await page.evaluate(() => [...document.querySelectorAll(".sl-exam-bar-pages .sl-exam-bar-page, .sl-exam-bar-menu [role='option']")].map((element) => element.textContent.trim())),
        ["Notenbuch", "Prüfungen", "Fragen", "Planung", "Lehrplan", "Stoffplanung", "Lehrstoff", "Allfälliges", "Sitzplan", "Kalender"]
      );
    } finally {
      await setPreferences(teacher, {});
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      await fetchAs(teacher, `/exam/api/curricula/${made.id}`, { method: "DELETE" });
    }
  });

  test("the forecast's page: an empty forecast, three clicks fill three lessons, push and Undo, pull, a lesson dragged, the lessons a week", async () => {
    const { id: curriculumId, itemIds } = await curriculumWithPages("WMC Forecast page 8XPL");
    const id = (await fetchAs(teacher, `/exam/api/curricula/${curriculumId}/forecasts`, { method: "POST", body: { name: "WMC Forecast page" } })).json.id;
    await openPage(page, `/exam/forecasts/${id}`, ".sl-exam-forecast-grid");
    assert.match(await page.$eval(".sl-exam-forecast-empty", (box) => box.textContent), /no lessons yet/);
    await click(page, '.sl-exam-forecast-add-lesson[data-semester="1"]');
    await page.waitForSelector(`${forecastCell(1)}.is-chosen`, { timeout: 10000 });
    assert.equal(await page.$(".sl-exam-forecast-empty"), null);

    for (const [index, item] of itemIds.slice(0, 3).entries()) {
      await click(page, `.sl-exam-plan-panel-add[data-item="${item}"]`);
      await page.waitForSelector(`${forecastCell(index + 2)}.is-chosen`, { timeout: 10000 });
    }
    assert.deepEqual(await forecastLessons(id), ["Basics", "Queries", "Panache", "-"]);
    assert.equal(await page.$$eval(".sl-exam-plan-panel-item.is-ticked", (ticked) => ticked.length), 3);

    // Making room: lesson 1 empty, the rest one on, a lesson more; Undo brings the four back.
    await click(page, `${forecastCell(1)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="push"]');
    assert.deepEqual(await eventually(() => forecastLessons(id), ["-", "Basics", "Queries", "Panache", "-"]), ["-", "Basics", "Queries", "Panache", "-"]);
    await undoLast(page);
    assert.deepEqual(await eventually(() => forecastLessons(id), ["Basics", "Queries", "Panache", "-"]), ["Basics", "Queries", "Panache", "-"]);

    // Taking the empty lesson out.
    await page.waitForSelector(`${forecastCell(4)} button.sl-exam-plan-lesson-menu`, { timeout: 10000 });
    await click(page, `${forecastCell(4)} button.sl-exam-plan-lesson-menu`);
    await click(page, '.sl-exam-menu-item[data-item="pull"]');
    assert.deepEqual(await eventually(() => forecastLessons(id), ["Basics", "Queries", "Panache"]), ["Basics", "Queries", "Panache"]);

    // Lesson 3 dragged onto lesson 1: the lessons between take their neighbour's.
    await page.waitForFunction(() => document.querySelectorAll(".sl-exam-forecast-cell").length === 3, { timeout: 10000 });
    await drag(page, `${forecastCell(3)} .sl-exam-plan-lesson-handle`, forecastCell(1));
    assert.deepEqual(await eventually(() => forecastLessons(id), ["Panache", "Basics", "Queries"]), ["Panache", "Basics", "Queries"]);

    // Two lessons a week: two rows for three lessons, no lesson changed.
    assert.equal(await page.$$eval('tr.sl-exam-plan-week[data-week^="1-"]', (rows) => rows.length), 1);
    await page.$eval(".sl-exam-forecast-per-week", (field) => {
      field.value = "2";
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForFunction(() => document.querySelectorAll('tr.sl-exam-plan-week[data-week^="1-"]').length === 2, { timeout: 10000 });
    assert.equal((await fetchAs(teacher, `/exam/api/forecasts/${id}`)).json.perWeek, 2);
    assert.deepEqual(await forecastLessons(id), ["Panache", "Basics", "Queries"]);
    await fetchAs(teacher, `/exam/api/curricula/${curriculumId}`, { method: "DELETE" });
    curriculum = null;
  });

  test("the forecast behind the plan: chosen, ghosts in the open lessons, a push moves them along, taken over and up to a lesson with Undo, a note takes over, back to the forecast, the deviation, none chosen", async () => {
    await write({});
    const { id } = await curriculumWithPages("WMC Forecast plan 8XPL");
    const forecastId = forecastOfTexts(id, 60);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: id, forecastId: null } });
    await openPlan(page);
    await page.waitForSelector(".sl-exam-plan-forecast-choice", { timeout: 10000 });
    assert.equal(await page.$(".sl-exam-plan-ghost"), null, "none: no ghost");
    await page.select(".sl-exam-plan-forecast-choice", String(forecastId));
    assert.equal(await eventually(async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.forecast?.id, forecastId), forecastId);

    const open = await ghostLessons();
    if (open.length < 4) {
      // Too close to the year's end for four open lessons: nothing to lay out.
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      return;
    }
    const [first, second, third] = open.map((lesson) => lesson.key);
    assert.deepEqual(open.slice(0, 3).map((lesson) => `${lesson.number} ${lesson.text}`), ["1 Basics", "2 F2", "3 F3"]);
    await page.waitForSelector(`.sl-exam-plan-cell[data-key="${first}"] .sl-exam-plan-ghost`, { timeout: 10000 });
    assert.equal(await ghostsShown(first), "Lesson plan: Basics");
    assert.ok(await page.$(".sl-exam-plan-deviation"), "the deviation line");

    // A lesson of its own in the first open lesson: the forecast starts in the next; a push across all moves it along.
    await write({ [first]: "Extra" });
    assert.equal((await ghostLessons())[0].key, second);
    await openPlan(page);
    await lessonMenu(page, first, "push-all");
    await eventually(async () => (await ghostLessons())[0].key, first);
    assert.equal(await eventually(() => ghostsShown(first), "Lesson plan: Basics"), "Lesson plan: Basics");
    await undoLast(page);
    assert.equal(await eventually(async () => (await ghostLessons())[0].key, second), second);
    await write({});

    // Taking over one lesson, Undo; up to the third, Undo.
    await openPlan(page);
    await lessonMenu(page, first, "take-over");
    assert.deepEqual(await eventually(() => contents(first), ["Basics"]), ["Basics"]);
    assert.equal(await eventually(() => ghostsShown(second), "Lesson plan: F2"), "Lesson plan: F2");
    await undoLast(page);
    assert.deepEqual(await eventually(() => contents(first), ["-"]), ["-"]);
    await page.waitForSelector(`.sl-exam-plan-cell[data-key="${third}"] button.sl-exam-plan-lesson-menu`, { timeout: 10000 });
    await lessonMenu(page, third, "take-over-up-to");
    assert.deepEqual(await eventually(() => contents(first, second, third), ["Basics", "F2", "F3"]), ["Basics", "F2", "F3"]);
    const deviation = () => page.$eval(".sl-exam-plan-deviation", (line) => line.textContent).catch(() => "");
    assert.match(await eventually(deviation, (text) => /lesson 3\b/.test(text)), /reached up to lesson 3\b/);
    await undoLast(page);
    assert.deepEqual(await eventually(() => contents(first, second, third), ["-", "-", "-"]), ["-", "-", "-"]);

    // A note typed into a ghost takes the lesson over with it.
    await page.waitForSelector(`.sl-exam-plan-cell[data-key="${first}"] .sl-exam-plan-ghost-note`, { timeout: 10000 });
    await page.type(`.sl-exam-plan-cell[data-key="${first}"] .sl-exam-plan-ghost-note`, "up to Step 2");
    await page.keyboard.press("Tab");
    const noted = async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}/plan`)).json.weeks.flatMap((week) => week.lessons.filter(Boolean)).find((lesson) => `${lesson.date}|${lesson.period}` === first)?.entries.map((entry) => `${entry.name ?? entry.text} ${entry.note}`);
    assert.deepEqual(await eventually(noted, ["Basics up to Step 2"]), ["Basics up to Step 2"]);

    // Back to the forecast from the first: asked with the count, the entry gone, the ghost back.
    await openPlan(page);
    await lessonMenu(page, first, "back-to-forecast");
    await page.waitForSelector("dialog[open] .sl-exam-plan-back-confirm", { timeout: 10000 });
    assert.match(await page.$eval("dialog[open]", (dialog) => dialog.textContent), /1 entry/);
    await click(page, "dialog[open] .sl-exam-plan-back-confirm");
    assert.deepEqual(await eventually(() => contents(first), ["-"]), ["-"]);
    assert.equal(await eventually(() => ghostsShown(first), "Lesson plan: Basics"), "Lesson plan: Basics");

    // None chosen: no ghost, no entry changed.
    await write({ [second]: "Kept" });
    await openPlan(page);
    await page.waitForSelector(".sl-exam-plan-forecast-choice", { timeout: 10000 });
    await page.select(".sl-exam-plan-forecast-choice", "");
    await page.waitForFunction(() => !document.querySelector(".sl-exam-plan-ghost"), { timeout: 10000 });
    assert.deepEqual(await contents(first, second), ["-", "Kept"]);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
    await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
    curriculum = null;
  });

  test("students and the forecast: the ghost with its mark and the explanation, replaced once the teacher plans the lesson, no actions, the forecast's page refused", async () => {
    await write({});
    const { id } = await curriculumWithPages("WMC Forecast students 8XPL");
    const forecastId = forecastOfTexts(id, 60);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: id, forecastId } });
    const target = student.page;
    const open = await ghostLessons();
    if (open.length > 0) {
      const { key } = open[0];
      await openPage(target, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan.is-student .sl-exam-plan-grid");
      await target.waitForSelector(`.sl-exam-plan-cell[data-key="${key}"] .sl-exam-plan-ghost .sl-exam-plan-ghost-mark`, { timeout: 10000 });
      assert.match(await target.$eval(".sl-exam-plan-forecast-explained", (line) => line.textContent), /expected/);
      assert.equal(await target.$$eval(".sl-exam-plan input, .sl-exam-plan .sl-exam-menu-button, .sl-exam-plan .sl-exam-drag-handle", (found) => found.length), 0, "no actions");
      await write({ [key]: "Real" });
      await openPage(target, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan-grid");
      const lesson = await target.$eval(`.sl-exam-plan-cell[data-key="${key}"]`, (td) => [td.querySelectorAll(".sl-exam-plan-ghost").length, td.querySelector(".sl-exam-plan-entry")?.textContent.trim()]);
      assert.deepEqual(lesson, [0, "Real"]);
    }
    assert.equal((await fetchAs(student, `/exam/api/forecasts/${forecastId}`)).status, 403);
    assert.deepEqual(await fetchAs(student, `/exam/forecasts/${forecastId}`), await fetchAs(student, absent), "the page is not there");
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
    await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
    curriculum = null;
  });

  test("the warning: the course page's next lesson with only the forecast and Take over without a warning, a text without warning; the start page's next lessons by day, a forecast one taken over there", async () => {
    await write({});
    const { id } = await curriculumWithPages("WMC Forecast warning 8XPL");
    const forecastId = forecastOfTexts(id, 60);
    // A second weekday, so that the next seven days usually hold lessons on two days.
    await setOwnLessons(teacher, course.id, [{ weekday: 1, period: 1 }, { weekday: 1, period: 4, label: "POSE" }, { weekday: 3, period: 2 }]);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: id, forecastId } });
    try {
      const next = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.nextLesson;
      if (next && next.entries.length === 0 && next.forecast.length > 0) {
        // Only the forecast: shown with Take over, and the lesson counts as prepared (lesson-log-tasks D8).
        assert.equal(next.warning, null);
        const key = `${next.date}|${next.period}`;
        await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-next-lesson");
        await page.waitForSelector(".sl-exam-next-lesson .sl-exam-take-over", { timeout: 10000 });
        assert.equal(await page.$(".sl-exam-next-lesson .sl-exam-unprepared"), null, "no warning beside the forecast");
        await click(page, ".sl-exam-next-lesson .sl-exam-take-over");
        assert.notDeepEqual(await eventually(() => contents(key), (shown) => shown[0] !== "-"), ["-"]);
        await page.waitForFunction(() => !document.querySelector(".sl-exam-next-lesson .sl-exam-plan-ghost"), { timeout: 10000 });
        await write({ [key]: "Repetition" });
        await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-next-lesson");
        assert.match(await page.$eval(".sl-exam-next-lesson", (box) => box.textContent), /Repetition/);
        assert.equal(await page.$(".sl-exam-next-lesson .sl-exam-unprepared"), null, "a text is enough");
      }

      // The start page: every lesson but the first of this course planned, so that one is unprepared.
      await write({});
      const ahead = (await fetchAs(teacher, "/exam/api/home/lessons")).json.lessonsAhead;
      const ours = ahead.lessons.filter((lesson) => lesson.course.id === course.id);
      await write(Object.fromEntries(ours.slice(1).map((lesson) => [`${lesson.date}|${lesson.period}`, "Planned"])));
      const answer = (await fetchAs(teacher, "/exam/api/home/lessons")).json.lessonsAhead;
      await openPage(page, "/exam/", ".sl-exam-home-lessons h2");
      if (answer.lessons.length === 0) {
        await page.waitForSelector(".sl-exam-home-lessons .sl-exam-home-no-lessons", { timeout: 10000 });
        assert.match(await page.$eval(".sl-exam-home-lessons", (box) => box.textContent), /No lesson of yours takes place/);
        return;
      }
      await page.waitForSelector(".sl-exam-home-lessons .sl-exam-home-day", { timeout: 10000 });
      const days = await page.$$eval(".sl-exam-home-lessons .sl-exam-home-day", (found) => found.map((day) => day.dataset.date));
      assert.deepEqual(days, [...new Set(answer.lessons.map((lesson) => lesson.date))]);
      if (answer.unprepared > 0) assert.match(await page.$eval(".sl-exam-home-unprepared-count", (count) => count.textContent), new RegExp(`${answer.unprepared} not prepared`));
      // A day's lessons as tiles (lesson-log-tasks D9): side by side and equally wide at 1440 px, one under the other at 390 px.
      const tiles = () =>
        page.$$eval(".sl-exam-home-lessons .sl-exam-home-lesson-list", (lists) => {
          const list = lists.find((each) => each.children.length >= 2);
          return list ? [...list.children].slice(0, 2).map((li) => li.getBoundingClientRect()).map((box) => [Math.round(box.top), Math.round(box.width)]) : null;
        });
      const viewport = page.viewport();
      try {
        await page.setViewport({ width: 1440, height: 900 });
        const wide = await tiles();
        if (wide) {
          assert.equal(wide[0][0], wide[1][0], `side by side: ${JSON.stringify(wide)}`);
          assert.equal(wide[0][1], wide[1][1], "equally wide");
          await page.setViewport({ width: 390, height: 844 });
          const narrow = await page.waitForFunction(() => {
            const list = [...document.querySelectorAll(".sl-exam-home-lessons .sl-exam-home-lesson-list")].find((each) => each.children.length >= 2);
            const [a, b] = [...list.children].map((li) => li.getBoundingClientRect());
            return b.top >= a.bottom;
          }, { timeout: 5000 }).catch(() => null);
          assert.ok(narrow, `one under the other at 390 px: ${JSON.stringify(await tiles())}`);
        }
      } finally {
        await page.setViewport(viewport);
      }
      const unprepared = answer.lessons.find((lesson) => lesson.course.id === course.id && lesson.entries.length === 0 && lesson.forecast.length > 0);
      if (unprepared) {
        assert.equal(unprepared.warning, null, "the forecast prepares it");
        const key = `${unprepared.date}|${unprepared.period}`;
        const row = `.sl-exam-home-lesson[data-key="${key}"][data-course="${course.id}"]`;
        assert.ok(await page.$(`${row} .sl-exam-plan-ghost`), "the forecast marked as forecast");
        assert.equal(await page.$eval(`${row} .sl-exam-home-lesson-link`, (link) => link.getAttribute("href")), `/exam/courses/${course.id}/plan?week=${unprepared.monday}`);
        await click(page, `${row} .sl-exam-take-over`);
        await eventually(() => contents(key), (shown) => shown[0] !== "-");
        await page.waitForFunction((selector) => !document.querySelector(`${selector} .sl-exam-plan-ghost`), { timeout: 10000 }, row);
        await page.waitForSelector(".sl-exam-undo-notice .sl-exam-undo", { timeout: 10000 });
      }
    } finally {
      await setOwnLessons(teacher, course.id, [{ weekday: 1, period: 1 }, { weekday: 1, period: 4, label: "POSE" }]);
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  // several-lesson-plans: the curriculum's list of lesson plans, create, rename, copy with "Use for", delete; the choice on the course page.
  test("several lesson plans: the curriculum's list with its courses, create, rename, copy and choose for the course, delete with confirmation, the choice on the course page, the old link", async () => {
    const { id } = await curriculumWithPages("WMC Several 8XPL");
    const main = forecastOfTexts(id, 3);
    await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: id, forecastId: main } });
    try {
      // The list: Main with this course; the only own course that chose it goes into the link, the bar keeps nothing else.
      await openPage(page, `/exam/curricula/${id}`, ".sl-exam-curriculum-forecasts");
      const listed = () =>
        page.$$eval(".sl-exam-forecast-list li", (lines) => lines.map((li) => [li.querySelector(".sl-exam-forecast-link").textContent, li.querySelector(".sl-exam-forecast-courses").textContent.trim(), li.querySelector(".sl-exam-forecast-link").getAttribute("href")]));
      assert.deepEqual(await listed(), [["Main", "8XPL WMC", `/exam/forecasts/${main}?course=${course.id}`]]);

      // A new one: created by name and opened, then listed without courses.
      await page.type(".sl-exam-forecast-new-name", "Projects first");
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-forecast-create button[type=submit]")]);
      await page.waitForSelector(".sl-exam-forecast-empty", { timeout: 10000 });
      const created = Number(new URL(page.url()).pathname.split("/").pop());
      await openPage(page, `/exam/curricula/${id}`, ".sl-exam-forecast-list");
      assert.deepEqual((await listed()).map(([name, courses]) => [name, courses]), [["Main", "8XPL WMC"], ["Projects first", "chosen by no course"]]);

      // Two lesson plans: the old link leads to the curriculum's page.
      await openPage(page, `/exam/curricula/${id}/forecast?course=${course.id}`, ".sl-exam-curriculum-forecasts");
      assert.equal(`${new URL(page.url()).pathname}${new URL(page.url()).search}`, `/exam/curricula/${id}?course=${course.id}`);

      // Renamed in place: the course keeps it under its new name.
      await openPage(page, `/exam/forecasts/${main}?course=${course.id}`, ".sl-exam-forecast-name");
      assert.equal(await page.$eval(".sl-exam-forecast-curriculum", (link) => link.textContent), "WMC Several 8XPL");
      await page.$eval(".sl-exam-forecast-name", (field) => {
        field.value = "Main course";
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      assert.equal(await eventually(async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.forecast?.name, "Main course"), "Main course");

      // Copied with "Use for" ticked: the copy holds the same lessons, the course uses it, and the copy's page opens.
      await openPage(page, `/exam/forecasts/${main}?course=${course.id}`, ".sl-exam-forecast-title");
      await click(page, ".sl-exam-forecast-title .sl-exam-menu-button");
      await click(page, '.sl-exam-menu-item[data-item="copy"]');
      await page.waitForSelector("dialog[open] .sl-exam-forecast-copy-use", { timeout: 10000 });
      assert.equal(await page.$eval("dialog[open] .sl-exam-forecast-copy-name", (field) => field.value), "Main course (copy)");
      assert.match(await page.$eval("dialog[open] .sl-exam-forecast-copy-use-label", (label) => label.textContent), /Use it for 8XPL WMC/);
      assert.equal(await page.$eval("dialog[open] .sl-exam-forecast-copy-use", (box) => box.checked), true);
      await page.$eval("dialog[open] .sl-exam-forecast-copy-name", (field) => (field.value = ""));
      await page.type("dialog[open] .sl-exam-forecast-copy-name", "Maier");
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, "dialog[open] .sl-exam-forecast-copy-confirm")]);
      await page.waitForSelector(".sl-exam-forecast-grid", { timeout: 10000 });
      const copy = (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.forecast;
      assert.equal(copy.name, "Maier");
      assert.equal(new URL(page.url()).pathname, `/exam/forecasts/${copy.id}`);
      assert.deepEqual(await forecastLessons(copy.id), await forecastLessons(main));

      // The bar's Lesson plan opens the chosen one.
      await openPlan(page);
      assert.equal((await readMenus(page)).planning.entries.find((entry) => entry.text === "Lesson plan").href, `/exam/forecasts/${copy.id}?course=${course.id}`);

      // The choice on the course page and on the lesson log: the curriculum's three and none.
      await openPage(page, `/exam/courses/${course.id}`, ".sl-exam-course-forecast-choice");
      assert.deepEqual(await page.$$eval(".sl-exam-course-forecast-choice option", (options) => options.map((option) => [option.textContent, option.selected])), [["none", false], ["Maier", true], ["Main course", false], ["Projects first", false]]);
      await page.select(".sl-exam-course-forecast-choice", String(created));
      assert.equal(await eventually(async () => (await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.forecast?.id, created), created);
      await openPlan(page);
      assert.equal(await page.$eval(".sl-exam-plan-forecast-choice", (select) => select.selectedOptions[0].textContent), "Projects first");

      // Deleted after a confirmation that names the course: the course uses none, and Planning leaves Lesson plan out.
      await openPage(page, `/exam/forecasts/${created}?course=${course.id}`, ".sl-exam-forecast-title");
      await click(page, ".sl-exam-forecast-title .sl-exam-menu-button");
      await click(page, '.sl-exam-menu-item[data-item="delete"]');
      await page.waitForSelector("dialog[open] .sl-exam-forecast-delete-confirm", { timeout: 10000 });
      assert.match(await page.$eval("dialog[open]", (dialog) => dialog.textContent), /1 course chose it \(8XPL WMC\)/);
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, "dialog[open] .sl-exam-forecast-delete-confirm")]);
      await page.waitForSelector(".sl-exam-curriculum-forecasts", { timeout: 10000 });
      assert.equal(new URL(page.url()).pathname, `/exam/curricula/${id}`);
      assert.deepEqual((await listed()).map(([name]) => name), ["Maier", "Main course"]);
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}`)).json.forecast, null);
      await openPlan(page);
      assert.deepEqual((await readMenus(page)).planning.entries.map((entry) => entry.text), ["Curriculum", "Lesson log"]);
    } finally {
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  /**
   * The school's clock fixed at `date` `time` (planning-bricks): the lesson
   * log's and the dates' answers carry it in place of the server's. With
   * `fast`, the page's time runs sixty times as fast and its long timers
   * shorten alike, so a lesson's end comes within a second.
   */
  const fixClock = (target, date, time, fast = false) =>
    target.evaluateOnNewDocument(
      (now, quick) => {
        const original = window.fetch;
        window.fetch = async (url, options) => {
          const response = await original(url, options);
          const address = String(url instanceof Request ? url.url : url).split("?")[0];
          if (!/\/(plan|plan\/student-view|lesson-dates)$/.test(address) || !response.ok) return response;
          // The same response, its body read with the clock replaced: its address and status stay.
          const answer = await response.clone().json();
          answer.now = now;
          const text = JSON.stringify(answer);
          Object.defineProperties(response, { json: { value: async () => JSON.parse(text) }, text: { value: async () => text } });
          return response;
        };
        if (quick) {
          const realNow = Date.now.bind(Date);
          const start = realNow();
          Date.now = () => start + (realNow() - start) * 60;
          const realTimeout = window.setTimeout.bind(window);
          window.setTimeout = (fn, delay, ...rest) => realTimeout(fn, delay >= 10000 ? delay / 60 : delay, ...rest);
        }
      },
      { date, time },
      fast
    );
  /** The time classes of the lessons named, on the open page: `past`, `now`, `next`, `future` or `-`. */
  const timeOf = (target, ...keys) =>
    target.evaluate(
      (wanted) =>
        wanted.map((key) => {
          const td = document.querySelector(`.sl-exam-plan-cell[data-key="${key}"]`);
          return td ? ["past", "now", "next", "future"].find((state) => td.classList.contains(`is-${state}`)) ?? "-" : "?";
        }),
      keys
    );

  /**
   * How the cells named look by their time, on the open page: the tray's
   * colour and whether its edge is in the colour of now. Past is green, the
   * running or next lesson keeps the plain tray with the orange ring, the
   * future is grey; nothing else frames lessons or marks a week.
   */
  const timeLook = (target, ...selectors) =>
    target.evaluate((wanted) => {
      const probe = document.createElement("span");
      document.querySelector(".sl-exam-plan").append(probe);
      const resolve = (name) => {
        probe.style.color = `var(${name})`;
        return getComputedStyle(probe).color;
      };
      const colours = { past: resolve("--sl-exam-surface-past"), future: resolve("--sl-exam-surface-future"), current: resolve("--sl-exam-surface-now"), now: resolve("--sl-exam-now") };
      probe.remove();
      const looks = wanted.map((selector) => {
        const tray = getComputedStyle(document.querySelector(selector), "::after");
        const ground = { [colours.past]: "green", [colours.future]: "grey", [colours.current]: "orange" }[tray.backgroundColor] ?? "plain";
        return `${ground}${tray.borderTopColor === colours.now ? " ringed" : ""}`;
      });
      return { looks, framed: document.querySelectorAll('[class*="is-ahead"]').length, thisWeek: document.querySelectorAll(".sl-exam-plan-current-mark").length };
    }, selectors);

  test("bricks (planning-bricks): items carry their kind, a brick is dragged by its surface into a slot, the block's counts follow, a click shows the note", async () => {
    const { id, itemIds } = await curriculumWithPages("WMC Bricks 8XPL");
    try {
      await fetchAs(teacher, `/exam/api/curricula/${id}/blocks`, { method: "POST", body: { semester: 1, title: "Empty one" } });
      await openPage(page, `/exam/curricula/${id}`, ".sl-exam-curriculum .sl-exam-item");
      const blocks = await page.$$eval(".sl-exam-block", (sections) => sections.map((section) => Number(section.dataset.block)));
      assert.deepEqual(
        await page.$$eval(".sl-exam-item", (items) => items.map((item) => [item.classList.contains("sl-exam-brick"), item.dataset.brick, item.dataset.kind ?? null])),
        [[true, "page", "PRES"], [true, "page", "PRES"], [true, "page", "EXE"], [true, "page", "TECH"]]
      );
      const counts = (block) => page.$$eval(`.sl-exam-block[data-block="${block}"] .sl-exam-block-count`, (spans) => spans.map((span) => span.textContent.replace(/\s+/g, " ").trim()).join(" "));
      assert.equal(await counts(blocks[0]), "2 PRES 1 EXE 1 TECH");
      assert.equal(await counts(blocks[1]), "Empty");

      // Grabbed by the brick's surface, away from its grip and link: a slot opens under the pointer, the brick lands in the other block.
      const from = `.sl-exam-item[data-item="${itemIds[2]}"]`;
      await page.$eval(from, (node) => node.scrollIntoView({ block: "center" }));
      const box = await (await page.$(from)).boundingBox();
      const target = await (await page.$(`.sl-exam-block[data-block="${blocks[1]}"] .sl-exam-items`)).boundingBox();
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
      assert.ok(await page.$(".sl-exam-items.is-drop-into, .is-movable.is-drop-before, .is-movable.is-drop-after"), "a slot while dragging");
      assert.equal(await page.$eval(".sl-exam-drag-ghost", (ghost) => ghost.classList.contains("is-brick")), true, "the ghost is the brick");
      await page.mouse.up();
      assert.equal(await eventually(() => counts(blocks[1]), "1 EXE"), "1 EXE");
      assert.equal(await counts(blocks[0]), "2 PRES 1 TECH");

      // An empty note is folded away; a click on the brick (not on its link) shows and focuses it.
      const brick = `.sl-exam-item[data-item="${itemIds[0]}"]`;
      assert.ok((await page.$eval(`${brick} .sl-exam-item-note`, (field) => field.getBoundingClientRect().width)) < 5, "folded while empty");
      const surface = await (await page.$(brick)).boundingBox();
      await page.mouse.click(surface.x + surface.width * 0.75, surface.y + surface.height / 2);
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("sl-exam-item-note")), true);
      assert.ok((await page.$eval(`${brick} .sl-exam-item-note`, (field) => field.getBoundingClientRect().width)) > 40, "shown with the focus");
    } finally {
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  test("a brick dragged slowly down and up over the others opens its slot at each place once, never back and forth and not at its own place, and moves it on only from a brick", async () => {
    const { id, itemIds } = await curriculumWithPages("WMC Bricks 8XPS");
    try {
      await openPage(page, `/exam/curricula/${id}`, ".sl-exam-curriculum .sl-exam-item");
      await page.$eval(`.sl-exam-item[data-item="${itemIds[0]}"]`, (node) => node.scrollIntoView({ block: "center" }));
      const slide = async (fromId, toId) => {
        const { marks, early } = await slideBrick(fromId, toId);
        assert.deepEqual(early, [], `the slot moved while the pointer was in a gap or the slot: ${marks.join(" → ")}`);
        return marks;
      };
      // Each slide with the dragged brick's own place, where no slot opens, and the one brick a slot may open after.
      const slides = [
        [await slide(itemIds[0], itemIds[3]), `${itemIds[1]}:before`, `${itemIds[3]}:after`],
        [await slide(itemIds[3], itemIds[0]), `${itemIds[2]}:after`, null],
      ];
      for (const [marks, own, last] of slides) {
        const path = marks.join(" → ");
        assert.ok(!marks.includes(own), `no slot at the brick's own place: ${path}`);
        assert.equal(new Set(marks).size, marks.length, `the slot came back to a place it had left: ${path}`);
        assert.ok(marks.length >= 2, `the slot passed the bricks: ${path}`);
        // "After a brick" is named "before the next one", so one place is never two marks.
        assert.ok(marks.every((mark) => !mark.endsWith(":after") || mark === last), `one place, one mark: ${path}`);
      }
    } finally {
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  test("a brick dragged slowly over a divider and into the next block opens its slot at each place once, and moves it on only from a brick", async () => {
    const { id, itemIds } = await curriculumWithPages("WMC Bricks 8XPD");
    const { db } = openDatabase(run.databasePath);
    let divider;
    let others;
    try {
      const block = db.prepare("SELECT block_id FROM curriculum_item WHERE id = ?").get(itemIds[0]).block_id;
      db.prepare("UPDATE curriculum_item SET position = position + 1 WHERE block_id = ? AND position >= 2").run(block);
      divider = db.prepare("INSERT INTO curriculum_item (block_id, position, kind) VALUES (?, 2, 'divider') RETURNING id").get(block).id;
      const next = db.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (?, 1, 1, 'Next') RETURNING id").get(id).id;
      const text = db.prepare("INSERT INTO curriculum_item (block_id, position, kind, text) VALUES (?, ?, 'text', ?) RETURNING id");
      others = [text.get(next, 0, "One").id, text.get(next, 1, "Two").id];
    } finally {
      db.close();
    }
    const viewport = page.viewport();
    try {
      // Tall enough for both blocks, so the pointer never leaves the window.
      await page.setViewport({ ...viewport, height: 1400 });
      await openPage(page, `/exam/curricula/${id}`, ".sl-exam-curriculum .sl-exam-item");
      await page.$eval(`.sl-exam-item[data-item="${itemIds[0]}"]`, (node) => node.scrollIntoView({ block: "start" }));
      for (const [from, to, step] of [[itemIds[0], others[1], 1], [others[1], itemIds[0], 1], [itemIds[0], others[1], 6], [others[1], itemIds[0], 6]]) {
        const { marks, early } = await slideBrick(from, to, step);
        const path = marks.join(" → ");
        console.log(`slide ${from} → ${to} by ${step} px (divider ${divider}): ${path} | early: ${early.join(", ")}`);
        assert.ok(marks.length >= 4, `the slot passed the divider and the block's edge: ${path}`);
        assert.equal(new Set(marks).size, marks.length, `the slot came back to a place it had left: ${path}`);
        assert.deepEqual(early, [], `the slot moved while the pointer was in a gap or the slot: ${path}`);
      }
    } finally {
      await page.setViewport(viewport);
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  test("the lesson log's time (planning-bricks): on Saturday the week's lessons past and Monday's next, a running lesson, a lesson ending while a field has the focus, the students' page", async () => {
    await write({ "2026-12-14|1": "Done", "2026-12-21|1": "Kept", "2026-12-21|4": "Later" });
    let fixed = await fixClock(page, "2026-12-19", "15:00");
    try {
      await openPlan(page);
      assert.deepEqual(await timeOf(page, "2026-12-14|1", "2026-12-14|4", "2026-12-21|1", "2026-12-21|4"), ["past", "past", "next", "future"]);
      assert.deepEqual(await timeLook(page, cell("2026-12-14", 1), cell("2026-12-21", 1), cell("2026-12-21", 4)), { looks: ["green", "plain ringed", "grey"], framed: 0, thisWeek: 0 });
      // The date column by the week's time: over green, the current week orange, to come grey; no words, no tick.
      assert.equal(await page.$eval(".sl-exam-plan-week.is-current", (row) => row.dataset.monday), "2026-12-14");
      assert.doesNotMatch(await page.$eval('.sl-exam-plan-week[data-monday="2026-12-14"]', (row) => row.textContent), /This week|✓/);
      const weekHead = (monday) => `.sl-exam-plan-week[data-monday="${monday}"] > .sl-exam-plan-week-cell`;
      assert.deepEqual((await timeLook(page, weekHead("2026-12-07"), weekHead("2026-12-14"), weekHead("2026-12-21"))).looks, ["green", "orange", "grey"]);
      // A day off still to come is grey under its hatching, and never the next lesson.
      assert.deepEqual(await timeOf(page, "2027-01-11|4"), ["future"]);
      assert.deepEqual((await timeLook(page, cell("2027-01-11", 4))).looks, ["grey"]);
      // Past in the cell's name only, not in words on the page.
      assert.match(await page.$eval(cell("2026-12-14", 1), (td) => td.getAttribute("aria-label")), /Past$/);
      assert.doesNotMatch(await page.$eval(cell("2026-12-14", 1), (td) => td.textContent), /Past/);
      assert.match(await page.$eval(cell("2026-12-21", 1), (td) => td.textContent), /Next lesson/);
      assert.deepEqual(await page.$$eval(`${cell("2026-12-14", 1)} .sl-exam-plan-entry`, (items) => items.map((item) => [item.dataset.brick, item.classList.contains("is-movable")])), [["text", true]]);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(fixed.identifier);
    }

    // Once over, the day off is green like the lessons around it, and its week's date too.
    fixed = await fixClock(page, "2027-01-12", "10:00");
    try {
      await openPlan(page);
      assert.deepEqual(await timeOf(page, "2027-01-11|4"), ["past"]);
      assert.deepEqual((await timeLook(page, cell("2027-01-11", 4), '.sl-exam-plan-week[data-monday="2026-12-21"] > .sl-exam-plan-week-cell')).looks, ["green", "green"]);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(fixed.identifier);
    }

    fixed = await fixClock(page, "2026-12-21", "08:30");
    try {
      await openPlan(page);
      assert.deepEqual(await timeOf(page, "2026-12-14|4", "2026-12-21|1", "2026-12-21|4"), ["past", "now", "future"], "running, and no next beside it");
      assert.deepEqual((await timeLook(page, cell("2026-12-21", 1), cell("2026-12-21", 4))).looks, ["plain ringed", "grey"]);
      assert.match(await page.$eval(cell("2026-12-21", 1), (td) => td.textContent), /Now/);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(fixed.identifier);
    }

    // A minute before the end, the time running fast: the mark moves on in place, the field keeps the focus and what is typed.
    fixed = await fixClock(page, "2026-12-21", "08:49", true);
    try {
      await openPlan(page);
      assert.deepEqual(await timeOf(page, "2026-12-21|1", "2026-12-21|4"), ["now", "future"]);
      const field = `${cell("2026-12-21", 1)} .sl-exam-plan-entry input:not(.sl-exam-plan-note-field)`;
      await page.focus(field);
      await page.keyboard.press("End");
      await page.keyboard.type(" on");
      await page.waitForFunction((key) => document.querySelector(`.sl-exam-plan-cell[data-key="${key}"]`).classList.contains("is-past"), { timeout: 10000 }, "2026-12-21|1");
      assert.deepEqual(await timeOf(page, "2026-12-21|1", "2026-12-21|4"), ["past", "next"]);
      assert.deepEqual((await timeLook(page, cell("2026-12-21", 1), cell("2026-12-21", 4))).looks, ["green", "plain ringed"], "the ring moved on");
      assert.deepEqual(await page.evaluate(() => [document.activeElement?.value, document.activeElement?.closest(".sl-exam-plan-cell")?.dataset.key]), ["Kept on", "2026-12-21|1"]);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(fixed.identifier);
    }

    const studentFixed = await fixClock(student.page, "2026-12-19", "15:00");
    try {
      await openPage(student.page, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan-grid");
      assert.deepEqual(await timeOf(student.page, "2026-12-14|1", "2026-12-21|1", "2026-12-21|4"), ["past", "next", "future"]);
      assert.deepEqual((await timeLook(student.page, cell("2026-12-14", 1), cell("2026-12-21", 1), cell("2026-12-21", 4))).looks, ["green", "plain ringed", "grey"]);
      assert.equal(await student.page.$eval(".sl-exam-plan-week.is-current", (row) => row.dataset.monday), "2026-12-14");
      // Compact: a lesson's head that says nothing takes no room, nothing is kept for grips or fields.
      assert.deepEqual(await student.page.$$eval(".sl-exam-plan-cell-head", (heads) => heads.filter((head) => head.childElementCount === 0 && head.getBoundingClientRect().height > 0).length), 0);
      assert.equal(await student.page.$(".sl-exam-plan-grid :is(.sl-exam-drag-handle, input, textarea)"), null);
      assert.equal(await student.page.$eval(`${cell("2026-12-14", 1)} .sl-exam-plan-entry`, (item) => item.classList.contains("sl-exam-brick") && !item.classList.contains("is-movable")), true);
    } finally {
      await student.page.removeScriptToEvaluateOnNewDocument(studentFixed.identifier);
    }
  });

  test("the lesson plan's dates (planning-bricks): the bar's course's lessons of this year, a cancelled one not counted, this week in view, past and next, no lesson left, none with another curriculum", async () => {
    const { id } = await curriculumWithPages("WMC Dates 8XPL");
    const forecastId = forecastOfTexts(id, 60);
    const fixed = await fixClock(page, "2026-12-19", "15:00");
    try {
      assert.equal((await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: id } })).status, 200);
      const dates = (await fetchAs(teacher, `/exam/api/courses/${course.id}/lesson-dates`)).json;
      const first = dates.semesters[0].lessons;
      const keys = first.map((lesson) => `${lesson.date}|${lesson.period}`);
      assert.ok(keys.includes("2027-01-11|1") && !keys.includes("2027-01-11|4"), "the conference's lesson is not counted");
      assert.ok(!keys.some((key) => key.startsWith("2026-12-28")), "nor the Christmas break");
      assert.ok(first.length < 60, "fewer lessons take place than the plan has");

      await openPage(page, `/exam/forecasts/${forecastId}?course=${course.id}`, ".sl-exam-forecast-grid");
      assert.match(await page.$eval(".sl-exam-forecast-dates", (line) => line.textContent), /Dates of 8XPL WMC this year/);
      const shownDates = await page.$$eval('.sl-exam-forecast-cell[data-semester="1"], .sl-exam-forecast-cell', (cells) =>
        cells.slice(0, 3).map((td) => td.querySelector(".sl-exam-forecast-date")?.textContent ?? "")
      );
      for (const [index, text] of shownDates.entries()) {
        const [, month, day] = first[index].date.split("-");
        assert.match(text, new RegExp(`${day}\\.${month}\\.`), `lesson ${index + 1} on ${first[index].date}`);
      }
      const thisWeek = first.findIndex((lesson) => lesson.date >= "2026-12-14" && lesson.date <= "2026-12-20") + 1;
      const next = first.findIndex((lesson) => lesson.date > "2026-12-19") + 1;
      assert.ok(thisWeek > 0 && next > 0);
      const states = await page.evaluate((numbers) => numbers.map((number) => {
        const td = document.querySelector(`.sl-exam-forecast-cell[data-number="${number}"]`);
        return ["is-past", "is-next", "is-this-week"].filter((name) => td.classList.contains(name)).join(" ");
      }), [1, thisWeek, next]);
      assert.deepEqual(states, ["is-past", "is-past is-this-week", "is-next"]);
      // As in the lesson log: past green (this week's no different), the next ringed, the rest grey, no frame and no "This week".
      const number = (n) => `.sl-exam-forecast-cell[data-number="${n}"]`;
      assert.deepEqual(await timeLook(page, number(1), number(thisWeek), number(next), number(next + 1)), { looks: ["green", "green", "plain ringed", "grey"], framed: 0, thisWeek: 0 });
      // A row's date column by the weeks its lessons are dated in: lesson 1's row is over, the last dated lesson's is to come.
      const rowHead = (n) => page.$eval(number(n), (td) => `.sl-exam-plan-week[data-week="${td.closest("tr").dataset.week}"] > .sl-exam-plan-week-cell`);
      assert.deepEqual((await timeLook(page, await rowHead(1), await rowHead(first.length))).looks, ["green", "grey"]);
      await page.waitForFunction(() => {
        const box = document.querySelector(".sl-exam-forecast-cell.is-this-week").getBoundingClientRect();
        const frame = document.querySelector(".sl-exam-plan-scroll").getBoundingClientRect();
        return box.top >= frame.top && box.bottom <= frame.bottom;
      }, { timeout: 5000 });
      assert.match(await page.$eval(`.sl-exam-forecast-cell[data-number="${first.length + 1}"] .sl-exam-forecast-date`, (span) => span.textContent), /No lesson left/);

      // The course on another curriculum: no dates, the hint.
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      await openPage(page, `/exam/forecasts/${forecastId}?course=${course.id}`, ".sl-exam-forecast-grid");
      assert.match(await page.$eval(".sl-exam-forecast-dates.is-none", (line) => line.textContent), /Choose a course/);
      assert.equal(await page.$(".sl-exam-forecast-date"), null);
    } finally {
      await page.removeScriptToEvaluateOnNewDocument(fixed.identifier);
      await fetchAs(teacher, `/exam/api/courses/${course.id}`, { method: "PUT", body: { curriculumId: null } });
      await fetchAs(teacher, `/exam/api/curricula/${id}`, { method: "DELETE" });
      curriculum = null;
    }
  });

  test("task bricks (lesson-log-tasks): hand-out and due bricks on the teacher's and the students' page, a due brick dragged keeps the gradebook date, a new date puts it back, a test moved with confirmation and Undo, the week rules", async () => {
    await write({});
    const { db } = openDatabase(run.databasePath);
    let homeworkId;
    let sittingId;
    try {
      const homework = createColumn(db, course.id, { kind: "homework", name: "Brick HW", date: "2027-03-15" });
      homeworkId = homework.id;
      db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2027-03-01')").run(homeworkId, pages.homework);
      // An online test five minutes into period 4 of 2027-03-08, for 50 minutes: no attempt, still to come, movable.
      const testId = db.prepare("INSERT INTO test (course_id, name, created_at, updated_at, kind) VALUES (?, 'Brick Test', 'x', 'x', 'online') RETURNING id").get(course.id).id;
      sittingId = db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 3000, 'x') RETURNING id").get(testId, new Date(viennaInstant("2027-03-08", "11:00")).toISOString(), new Date(viennaInstant("2027-03-08", "11:50")).toISOString()).id;
    } finally {
      db.close();
    }
    const brick = (key, role) => `${cell(...key.split("|").map((part, index) => (index ? Number(part) : part)))} .sl-exam-plan-task[data-role="${role}"]`;
    try {
      await openPlan(page, "?week=2027-03-01");
      await page.waitForSelector(brick("2027-03-01|1", "handout"), { timeout: 10000 });
      const handout = await page.$eval(brick("2027-03-01|1", "handout"), (li) => [li.textContent, li.querySelector("a")?.getAttribute("href"), li.querySelector(".sl-exam-drag-handle") !== null]);
      assert.match(handout[0], /Homework.*Brick HW.*due 15\D03\D2027/);
      assert.equal(handout[1], `/exam/courses/${course.id}/gradebook?semester=ss`);
      assert.ok(handout[2], "a brick is moved by its handle");
      assert.match(await page.$eval(brick("2027-03-15|5", "due"), (li) => li.textContent), /Due.*Brick HW/);
      assert.equal(await page.$eval(brick("2027-03-15|5", "due"), (li) => getComputedStyle(li).borderLeftWidth), "4px");
      assert.doesNotMatch(await page.$eval('.sl-exam-plan-week[data-monday="2027-03-15"] .sl-exam-plan-info', (td) => td.textContent), /Brick HW/, "not in Info");
      // The Info column, a lesson's and the week's date cell under the week's rule.
      const rules = await page.$eval('.sl-exam-plan-week[data-monday="2027-03-08"]', (row) => [...row.children].map((child) => getComputedStyle(child).borderTopWidth));
      assert.ok(rules.every((width) => width === "3px"), JSON.stringify(rules));

      // Dragged past the Easter break: stays there, the gradebook date does not move.
      await drag(page, `${brick("2027-03-15|5", "due")} .sl-exam-drag-handle`, cell("2027-04-05", 1));
      await page.waitForSelector(brick("2027-04-05|1", "due"), { timeout: 10000 });
      const heldOn = () => {
        const opened = openDatabase(run.databasePath);
        try {
          return opened.db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(homeworkId).held_on;
        } finally {
          opened.db.close();
        }
      };
      assert.equal(heldOn(), "2027-03-15");
      await openPlan(page, "?week=2027-04-05");
      await page.waitForSelector(brick("2027-04-05|1", "due"), { timeout: 10000 });
      assert.match(await page.$eval(brick("2027-04-05|1", "due"), (li) => li.textContent), /15\D03\D2027/, "the real due date");
      // A new due date in the gradebook puts it back by its date.
      const changed = await fetchAs(teacher, `/exam/api/assessments/${homeworkId}`, { method: "PUT", body: { date: "2027-04-12" } });
      assert.equal(changed.status, 200, JSON.stringify(changed.json));
      await openPlan(page, "?week=2027-04-12");
      await page.waitForSelector(brick("2027-04-12|5", "due"), { timeout: 10000 });
      assert.equal(await page.$(brick("2027-04-05|1", "due")), null);

      // The test dragged from period 4 to period 1 of 2027-03-15: asked, moved by its offset, and back with Undo.
      await openPlan(page, "?week=2027-03-08");
      const sitting = `.sl-exam-plan-sitting[data-sitting="${sittingId}"]`;
      await page.waitForSelector(`${cell("2027-03-08", 4)} ${sitting}`, { timeout: 10000 });
      // Taken by its tag: its name is a link, which is followed, never dragged.
      await drag(page, `${sitting} .sl-exam-plan-tag`, cell("2027-03-15", 1));
      await page.waitForSelector("dialog[open].sl-exam-plan-move-test-dialog", { timeout: 10000 });
      assert.match(await page.$eval("dialog[open].sl-exam-plan-move-test-dialog", (dialog) => dialog.textContent), /Brick Test.*Mon.*15\D03\D2027.*08:05/);
      await click(page, "dialog[open] .sl-exam-plan-move-test-confirm");
      await page.waitForSelector(`${cell("2027-03-15", 1)} .sl-exam-plan-sitting`, { timeout: 10000 });
      const opensAt = () => {
        const opened = openDatabase(run.databasePath);
        try {
          const row = opened.db.prepare("SELECT opens_at, closes_at FROM sitting WHERE id = ?").get(sittingId);
          return [row.opens_at, row.closes_at];
        } finally {
          opened.db.close();
        }
      };
      assert.deepEqual(opensAt(), [new Date(viennaInstant("2027-03-15", "08:05")).toISOString(), new Date(viennaInstant("2027-03-15", "08:55")).toISOString()]);
      await undoLast(page);
      await eventually(opensAt, (times) => times[0] === new Date(viennaInstant("2027-03-08", "11:00")).toISOString());

      // The students' page: the hand-out brick of the seeded homework links its handout, the due brick links nothing, no handle.
      await openPage(student.page, `/exam/my/courses/${course.id}/plan`, ".sl-exam-plan.is-student .sl-exam-plan-grid");
      const seen = await student.page.$eval(`${cell("2026-09-07", 1)} .sl-exam-plan-task[data-role="handout"]`, (li) => [li.textContent, li.querySelector("a")?.getAttribute("href"), li.querySelector(".sl-exam-drag-handle")]);
      assert.match(seen[0], /Panache HW/);
      assert.match(seen[1], /^\/exam\/my\/homework\/\d+\/handout$/);
      assert.equal(seen[2], null);
      assert.equal(await student.page.$eval(`${cell("2027-02-01", 5)} .sl-exam-plan-task[data-role="due"]`, (li) => li.querySelector("a")), null);
    } finally {
      const opened = openDatabase(run.databasePath);
      try {
        opened.db.prepare("DELETE FROM plan_entry WHERE task_id = ?").run(homeworkId);
        opened.db.prepare("DELETE FROM homework_handout WHERE assessment_id = ?").run(homeworkId);
        opened.db.prepare("DELETE FROM assessment WHERE id = ?").run(homeworkId);
        opened.db.prepare("DELETE FROM sitting WHERE id = ?").run(sittingId);
        opened.db.prepare("DELETE FROM test WHERE name = 'Brick Test' AND course_id = ?").run(course.id);
      } finally {
        opened.db.close();
      }
    }
  });
});
