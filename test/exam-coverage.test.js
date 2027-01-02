/**
 * Coverage of a study programme (`legal-competence-floor`), in the browser:
 * the page that lists what is below the floor "at least one competence per
 * legal competence" over the subjects of a programme - the summary, the lines
 * a class follows, the classes planned for themselves, the folded lines no
 * class follows, the two findings named apart, a subject without a line, one
 * without a legal competence and a grade outside the table of lessons -, its
 * links to where a finding is mended, who reads it, the counter in the band
 * of a curriculum's first page and in a subject's sheet on the board, the
 * entry in the bar's Planning list, both themes and a phone's width.
 *
 * In a process of its own against a database of its own, as `exam.test.js`.
 * The school is entered straight into that database; the derivation is
 * checked without a browser (`exam-floor.test.js`), the routes and the MCP
 * tool in `exam-board-routes.test.js`.
 */

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { applicationUrl, click, eventually, keepEvidenceOnFailure, openPage, reauthenticate, setPreferences, sharedSession, shutdown, useExamModule } from "./harness.js";
import { chooseInMenu, readBar, readMenus } from "./exam-bar.js";
import { setLineBlockUse } from "../exam/class-curriculum.js";
import { cohortOf, createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, removeCompetence, setCover } from "../exam/competences.js";
import { addBlock, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createLine, cutLoose, followLine, setDefaultLine } from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { enterTeacher } from "./exam-fixtures.js";

const run = useExamModule();
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

/** The school year that holds today. */
const now = new Date();
const start = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const yearOf = (from) => ({ name: `${from}/${String((from + 1) % 100).padStart(2, "0")}`, startsOn: `${from}-09-01`, summerStartsOn: `${from + 1}-02-15`, endsOn: `${from + 1}-08-31` });

/** Asks `address` as `session`: `{ status, json }`, `json` null for a page. */
async function ask(session, address) {
  return session.page.evaluate(async (url) => {
    const response = await fetch(url, { credentials: "include", headers: { Accept: url.includes("/api/") ? "application/json" : "text/html" }, redirect: "manual" });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // A page, or a refusal in words.
    }
    return { status: response.status, json };
  }, `${applicationUrl}${address}`);
}

describe("Coverage of a study programme (legal-competence-floor)", () => {
  let teacher;
  let admin;
  let student;
  let made;
  const shots = process.env.SAFELEARN_TEST_SHOTS;
  /** With `SAFELEARN_TEST_SHOTS`: a picture, and the page's markup beside it, which another browser can lay out with the real stylesheets. */
  const shot = async (page, name) => {
    if (!shots) return;
    await page.screenshot({ path: path.join(shots, `coverage-${name}.png`), fullPage: true });
    await writeFile(path.join(shots, `coverage-${name}.html`), await page.content());
  };
  const text = (page, selector) => page.$eval(selector, (element) => element.innerText.replace(/\s+/g, " ").trim());
  /** The entries of a subject's group as `[name, below, findings]`, `findings` per finding its legal competences' texts. */
  const entries = (page, subject, group) =>
    page.$$eval(`.sl-exam-floor-subject[data-subject="${subject}"] [data-group="${group}"] .sl-exam-floor-entry`, (list) =>
      list.map((entry) => [
        entry.querySelector(".sl-exam-floor-entry-name").innerText.trim(),
        entry.dataset.below === "true",
        Object.fromEntries([...entry.querySelectorAll(".sl-exam-floor-finding")].map((finding) => [finding.dataset.finding, [...finding.querySelectorAll(".sl-exam-floor-legal > li > a")].map((link) => link.innerText.replace(/\s+/g, " ").trim())])),
      ])
    );
  /** An address without what the bar has chosen (`year`, `class`, `course`), which every link of the module keeps. */
  const bare = (address) => address.replace(/[?&](year|class|course)=\d+/g, "").replace(/^([^?]*)&/, "$1?");
  const summary = (page) => page.$eval(".sl-exam-floor-summary", (element) => ({ ...element.dataset, text: element.innerText.replace(/\s+/g, " ").trim() }));

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await reauthenticate(session).catch(() => {});
    await setPreferences(teacher, {});
    await setPreferences(admin, {});
    const username = teacher.username.toLowerCase();
    const { db } = openDatabase(run.databasePath);
    try {
      const year = createYear(db, yearOf(start));
      setCurrentYear(db, year.id);
      const curriculum = (name, fullName) => createCurriculum(db, { name, fullName }).id;
      const block = (curriculumId, grade, semester, title, offered = false) => addBlock(db, curriculumId, { grade, semester, title, offered }).blocks.find((each) => each.title === title).id;
      const standardOf = (curriculumId) => {
        const id = createLine(db, curriculumId, { name: "Standard" }, null);
        setDefaultLine(db, curriculumId, id);
        return id;
      };

      // CWMC: four legal competences; `Standard` meets the floor.
      const wmc = curriculum("CWMC", "Web and Mobile Computing");
      const blocks = { docker: block(wmc, 4, 1, "Docker"), kubernetes: block(wmc, 5, 1, "Kubernetes"), podman: block(wmc, 4, 1, "Podman", true) };
      const legal = {
        l41: addLegalCompetence(db, wmc, { grade: 4, name: "Containers" }),
        l51: addLegalCompetence(db, wmc, { grade: 5, name: "Clusters" }),
        l52: addLegalCompetence(db, wmc, { grade: 5, name: "Operations" }),
        l53: addLegalCompetence(db, wmc, { grade: 5, name: "Security" }),
      };
      const standard = standardOf(wmc);
      const competence = (name, legalId, ...carriers) => {
        const id = addCompetence(db, standard, { name, legalId });
        for (const blockId of carriers) setCover(db, standard, blockId, id, true);
        return id;
      };
      const c = {
        build: competence("Build containers", legal.l41, blocks.docker),
        images: competence("Build images", legal.l41),
        cluster: competence("Run a cluster", legal.l51, blocks.kubernetes),
        operate: competence("Plan operations", legal.l52, blocks.kubernetes),
        secure: competence("Secure a cluster", legal.l53, blocks.kubernetes),
      };
      const programme = setProgramme(db, {
        name: "Coverage Test",
        code: "hct",
        source: "Annex 1",
        subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 3, 3] }],
      });
      // `Maier`, a colleague's: leaves `Docker` out and holds nothing under 5.3; `Podman`, which it does not take, covers `Build images` there.
      const maier = createLine(db, wmc, { name: "Maier", copyOf: standard }, { username: "coverage-colleague" });
      setLineBlockUse(db, maier, blocks.docker, false, { programmeId: programme, username: "coverage-colleague" });
      setCover(db, maier, blocks.podman, c.images, true);
      removeCompetence(db, maier, c.secure);
      // Two drafts nobody follows: an empty one, and a copy of `Standard` that meets the floor.
      const draft = createLine(db, wmc, { name: "Draft" }, { username: "coverage-colleague" });
      createLine(db, wmc, { name: "Spare", copyOf: standard }, { username: "coverage-colleague" });

      // CDBI holds legal competences and no line, CGGP no legal competence, CSYP a legal competence of a grade without lessons.
      const dbi = curriculum("CDBI", "Databases");
      addLegalCompetence(db, dbi, { grade: 4, name: "SQL" });
      addLegalCompetence(db, dbi, { grade: 5, name: "NoSQL" });
      const ggp = curriculum("CGGP", "Geography");
      standardOf(ggp);
      const syp = curriculum("CSYP", "System Planning");
      addLegalCompetence(db, syp, { grade: 1, name: "Basics" });
      standardOf(syp);
      setProgramme(db, {
        programmeId: programme,
        name: "Coverage Test",
        code: "hct",
        source: "Annex 1",
        subjects: [
          { curriculumId: wmc, lessons: [0, 0, 0, 3, 3] },
          { curriculumId: dbi, lessons: [0, 0, 2, 2, 2] },
          { curriculumId: ggp, lessons: [2, 2, 0, 0, 0] },
          { curriculumId: syp, lessons: [0, 0, 2, 2, 2] },
        ],
      });
      // A second programme, by name before the first, in which nothing is below the floor.
      const pos = curriculum("CPOS", "Programming");
      const loops = block(pos, 1, 1, "Loops");
      const posLine = standardOf(pos);
      setCover(db, posLine, loops, addCompetence(db, posLine, { name: "Write loops", legalId: addLegalCompetence(db, pos, { grade: 1, name: "Control flow" }) }), true);
      const clean = setProgramme(db, { name: "Clean Test", code: "hcc", source: "Annex 2", subjects: [{ curriculumId: pos, lessons: [4, 4, 4, 4, 4] }] });

      const klass = (name, seen, curriculumId, subject) => {
        const id = createClass(db, year.id, { name, students: [{ username: "coverage-pupil", name: "Coverage Pupil" }] }).id;
        if (seen) enterTeacher(db, id, username);
        const course = createCourse(db, id, { subject });
        updateCourse(db, course.id, { curriculumId });
        return { id, cohort: cohortOf(name.toLowerCase(), year), courseId: course.id };
      };
      // 4XHCT follows `Maier`, 5XHCT the default line, 5YHCT - which the teacher does not see - is planned for itself without 5.2, and 5ZHCT, which the teacher sees, is planned for itself and meets the floor.
      const follower = klass("4XHCT", true, wmc, "CWMC");
      const standardClass = klass("5XHCT", true, wmc, "CWMC");
      const hidden = klass("5YHCT", false, wmc, "CWMC");
      const own = klass("5ZHCT", true, wmc, "CWMC");
      const cleanClass = klass("1XHCC", true, pos, "CPOS");
      followLine(db, follower.cohort, wmc, maier, {}, { username: "coverage-colleague" });
      const hiddenLine = cutLoose(db, hidden.cohort, wmc, { username: "coverage-colleague" }).lineId;
      removeCompetence(db, hiddenLine, competencesOf(db, wmc, hiddenLine).find((each) => each.name === "Plan operations").id);
      const ownLine = cutLoose(db, own.cohort, wmc, { username }).lineId;
      made = { wmc, dbi, ggp, syp, pos, programme, clean, legal, c, standard, maier, draft, follower, standardClass, hidden, own, ownLine, cleanClass };
    } finally {
      db.close();
    }
  });

  after(async () => {
    await shutdown();
  });

  test("an admin reads the page: the summary, the subjects in order, the lines a class follows, the classes planned for themselves, the folded drafts, the two findings apart; nothing on it changes anything", async () => {
    const page = admin.page;
    const { wmc, dbi, ggp, syp, programme, maier, legal, hidden, own } = made;
    await openPage(page, `/exam/programmes/${programme}/coverage`, ".sl-exam-floor-summary");
    assert.equal(await text(page, "#markdown-content h1"), "Coverage");
    assert.match(await text(page, ".sl-exam-floor-what"), /each legal competence needs at least one competence there, and a block that is taught there has to cover one of them/);
    // One subject, one line a class follows and one class planned for itself; the empty draft and CSYP's default line, which no class follows, apart.
    assert.deepEqual(await summary(page), { subjects: "1", lines: "1", classes: "1", unfollowed: "2", text: "Below the floor: 1 subject · 1 line a class follows · 1 class planned for itself. And 2 lines no class follows." });
    assert.deepEqual(await page.$$eval(".sl-exam-floor-subject", (list) => list.map((subject) => subject.querySelector("h2").innerText.replace(/\s+/g, " ").trim())), [
      "CWMC Web and Mobile Computing 4 legal competences",
      "CDBI Databases 2 legal competences",
      "CGGP Geography 0 legal competences",
      "CSYP System Planning 1 legal competence",
    ]);
    // The default line first, then the others by name; each says in words that nothing is below the floor, or lists its findings.
    assert.deepEqual(await entries(page, wmc, "followed"), [
      ["Standard", false, {}],
      ["Maier", true, { without: ["5.3 Security"], "not-carried": ["4.1 Containers"] }],
    ]);
    const lineEntry = (id) => `.sl-exam-floor-entry[data-line="${id}"]`;
    assert.match(await text(page, lineEntry(made.standard)), /^Standard Default line Owners: nobody · Classes: 5XHCT Nothing below the floor\.$/);
    assert.match(await text(page, lineEntry(maier)), /^Maier Owners: coverage-colleague · Classes: 4XHCT Without a competence \(1\) 5\.3 Security No block in use \(1\)/);
    assert.deepEqual(
      await page.$$eval(`${lineEntry(maier)} .sl-exam-floor-competences > li`, (list) => list.map((item) => item.innerText.replace(/\s+/g, " ").trim())),
      ["4.1.1 Build containers: covered only by: Docker (left out)", "4.1.2 Build images: covered only by: Podman (offer, not taken)"],
      "each competence with the blocks that cover it and are not used, and why"
    );
    // The classes planned for themselves, by their class of this year and with the line they were copied from.
    assert.deepEqual(await entries(page, wmc, "own"), [
      ["5YHCT", true, { without: ["5.2 Operations"] }],
      ["5ZHCT", false, {}],
    ]);
    assert.match(await text(page, `.sl-exam-floor-entry[data-class="${hidden.id}"]`), /^5YHCT copied from Standard Without a competence \(1\) 5\.2 Operations$/);
    assert.match(await text(page, `.sl-exam-floor-entry[data-class="${own.id}"]`), /^5ZHCT copied from Standard Nothing below the floor\.$/);
    // The lines no class follows: folded, the summary counts them and those below the floor.
    const drafts = `.sl-exam-floor-subject[data-subject="${wmc}"] details[data-group="unfollowed"]`;
    assert.deepEqual([await page.$eval(drafts, (details) => details.open), await text(page, `${drafts} > summary`)], [false, "2 lines no class follows · 1 of them below the floor"]);
    await page.focus(`${drafts} > summary`);
    await page.keyboard.press("Enter");
    await page.waitForFunction((selector) => document.querySelector(selector).open, { timeout: 10000 }, drafts);
    assert.deepEqual(await entries(page, wmc, "unfollowed"), [
      ["Draft", true, { without: ["4.1 Containers", "5.1 Clusters", "5.2 Operations", "5.3 Security"] }],
      ["Spare", false, {}],
    ]);
    await shot(page, "admin");
    // A subject without a line, one without a legal competence, and a grade outside the table of lessons.
    assert.equal(await text(page, `.sl-exam-floor-subject[data-subject="${dbi}"] [data-state]`), "This subject has no line yet. Competences belong to a line, so there is nothing to check.");
    assert.equal(await page.$(`.sl-exam-floor-subject[data-subject="${dbi}"] .sl-exam-floor-finding`), null, "no finding without a line");
    assert.equal(await text(page, `.sl-exam-floor-subject[data-subject="${ggp}"] [data-state]`), "No legal competence entered yet.");
    assert.equal(await text(page, `.sl-exam-floor-subject[data-subject="${syp}"] [data-state="no-followed"]`), "No class follows a line of this subject.");
    await page.$eval(`.sl-exam-floor-subject[data-subject="${syp}"] details`, (details) => (details.open = true));
    assert.equal(await text(page, `.sl-exam-floor-subject[data-subject="${syp}"] .sl-exam-floor-legal > li`), "1.1 Basics (grade 1 is outside the table of lessons)");
    // Nothing is told by colour alone: every finding carries a sign and its words, every entry without one says so.
    assert.equal(await page.$$eval(".sl-exam-floor-finding h4", (list) => list.every((heading) => heading.querySelector("svg") && heading.innerText.trim().length > 0)), true);
    // The page changes nothing: the one control is the change between programmes.
    assert.deepEqual(await page.$$eval(".sl-exam-floor button, .sl-exam-floor input, .sl-exam-floor textarea, .sl-exam-floor select", (list) => list.map((control) => control.dataset.focus ?? control.tagName)), ["programme"]);
    // Each legal competence leads to where it is opened: the first page with the line for a line, the board with the subject for a class.
    assert.equal(bare(await page.$eval(`${lineEntry(maier)} [data-legal="${legal.l53}"]`, (link) => link.getAttribute("href"))), `/exam/curricula/${wmc}?line=${maier}&legal=${legal.l53}`);
    assert.equal(bare(await page.$eval(`.sl-exam-floor-entry[data-class="${hidden.id}"] [data-legal="${legal.l52}"]`, (link) => link.getAttribute("href"))), `/exam/classes/${hidden.id}/curriculum?subject=${wmc}&legal=${legal.l52}`);
    assert.equal(bare(await page.$eval(`.sl-exam-floor-entry[data-class="${hidden.id}"] .sl-exam-floor-entry-name`, (link) => link.getAttribute("href"))), `/exam/classes/${hidden.id}/curriculum?subject=${wmc}`);
  });

  test("to where it is mended: a line opens the first page with that line chosen, whose band counts both findings and leads back; a legal competence opens in the sheet; a line that meets the floor says nothing", async () => {
    const page = admin.page;
    const { wmc, programme, maier, legal, standard } = made;
    await openPage(page, `/exam/programmes/${programme}/coverage`, `.sl-exam-floor-entry[data-line="${maier}"]`);
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, `.sl-exam-floor-entry[data-line="${maier}"] .sl-exam-floor-entry-name`)]);
    await page.waitForSelector(".sl-exam-floor-count", { visible: true, timeout: 20000 });
    assert.match(bare(page.url()), new RegExp(`/exam/curricula/${wmc}\\?line=${maier}$`));
    assert.equal(await page.$eval('[data-focus="line"], .sl-exam-line-chooser select', (select) => select.selectedOptions[0].innerText.trim()), "Maier");
    // The band: both counts in words with a sign, and the way to Coverage of the programme that holds the curriculum.
    assert.equal(await text(page, ".sl-exam-board-tools .sl-exam-floor-count"), "1 legal competence without a competence · 1 without a block in use Coverage");
    assert.deepEqual(await page.$eval(".sl-exam-board-tools .sl-exam-floor-count", (line) => [line.dataset.without, line.dataset.notCarried, Boolean(line.querySelector("svg")), line.querySelector("a").getAttribute("href")]).then(([a, b, sign, href]) => [a, b, sign, bare(href)]), ["1", "1", true, `/exam/programmes/${programme}/coverage`]);
    // The statements per grade stay as they are.
    assert.match(await text(page, ".sl-exam-subject-told"), /Security has no competence yet\./);
    await shot(page, "first-page-band");
    // A legal competence of the list opens in the first page's sheet.
    await openPage(page, `/exam/curricula/${wmc}?line=${maier}&legal=${legal.l53}`, ".sl-exam-subject-sheet.has-choice");
    assert.match(await text(page, ".sl-exam-subject-sheet"), /Security/);
    // The default line meets the floor: the band says nothing of it.
    await openPage(page, `/exam/curricula/${wmc}?line=${standard}`, ".sl-exam-board-tools");
    await page.waitForSelector(".sl-exam-curriculum-used", { timeout: 20000 });
    assert.equal(await page.$(".sl-exam-floor-count"), null);
    // Back from the band to the page.
    await openPage(page, `/exam/curricula/${wmc}?line=${maier}`, ".sl-exam-floor-count a");
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-floor-count a")]);
    await page.waitForSelector(".sl-exam-floor-summary", { visible: true, timeout: 20000 });
    assert.match(bare(page.url()), new RegExp(`/exam/programmes/${programme}/coverage$`));
  });

  test("every teacher reads the page and sees every line, but no class they do not see; a student is refused the page and its data", async () => {
    const page = teacher.page;
    const { wmc, programme, hidden, own } = made;
    await openPage(page, `/exam/programmes/${programme}/coverage`, ".sl-exam-floor-summary");
    // The teacher owns no line and is no admin: every line with its findings, no control but the change of programme.
    assert.deepEqual((await entries(page, wmc, "followed")).map(([name, below]) => [name, below]), [["Standard", false], ["Maier", true]]);
    assert.deepEqual(await page.$$eval(".sl-exam-floor button, .sl-exam-floor input, .sl-exam-floor textarea, .sl-exam-floor select", (list) => list.map((control) => control.dataset.focus ?? control.tagName)), ["programme"]);
    // 5YHCT, which the teacher does not see, has no entry and is not counted; 5ZHCT, which they see, is listed.
    assert.deepEqual(await entries(page, wmc, "own"), [["5ZHCT", false, {}]]);
    assert.equal(await page.$(`.sl-exam-floor-entry[data-class="${hidden.id}"]`), null);
    assert.doesNotMatch(await text(page, ".sl-exam-floor"), /5YHCT/);
    const told = await summary(page);
    assert.deepEqual([told.classes, told.text], ["0", "Below the floor: 1 subject · 1 line a class follows. And 2 lines no class follows."]);
    const data = await ask(teacher, `/exam/api/programmes/${programme}/coverage`);
    assert.deepEqual([data.status, data.json.subjects[0].classes.map((each) => each.classId)], [200, [own.id]]);
    // A student is refused both.
    assert.equal((await ask(student, `/exam/api/programmes/${programme}/coverage`)).status, 403);
    const refused = await ask(student, `/exam/programmes/${programme}/coverage`);
    assert.ok(refused.status !== 200, `the page is refused to a student (${refused.status})`);
  });

  test("from the board and on the board: the way to Coverage from the board of the programme, of a line and of a class; a subject's sheet counts what is below the floor for a line and a class, and not for the school's standard", async () => {
    const page = teacher.page;
    const { wmc, programme, maier, follower, standardClass } = made;
    const count = () =>
      page
        .$eval(".sl-exam-board-sheet .sl-exam-floor-count", (line) => [line.innerText.replace(/\s+/g, " ").trim(), line.querySelector("a").getAttribute("href")])
        .then(([words, href]) => [words, bare(href)])
        .catch(() => null);
    const toCoverage = () => page.$eval(".sl-exam-board-to-coverage", (link) => [link.innerText.trim(), link.getAttribute("href")]).then(([words, href]) => [words, bare(href)]);
    // The school's standard: the way to the page, and no count in the sheet.
    await openPage(page, `/exam/programmes/${programme}?subject=${wmc}`, ".sl-exam-board-sheet h3");
    assert.deepEqual(await toCoverage(), ["Coverage", `/exam/programmes/${programme}/coverage`]);
    assert.equal(await count(), null, "the school's standard shows no count");
    // A line's board: the counts of that line, above the legal competences.
    await openPage(page, `/exam/programmes/${programme}?line=${maier}&subject=${wmc}`, ".sl-exam-board-sheet .sl-exam-floor-count");
    assert.deepEqual(await count(), ["1 legal competence without a competence · 1 without a block in use Coverage", `/exam/programmes/${programme}/coverage`]);
    assert.ok(
      await page.evaluate(() => {
        const line = document.querySelector(".sl-exam-board-sheet .sl-exam-floor-count");
        const list = document.querySelector(".sl-exam-board-sheet .sl-exam-board-legal-list:not(.sl-exam-board-missing)");
        return Boolean(line.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING);
      }),
      "above the subject's legal competences"
    );
    assert.equal((await toCoverage())[1], `/exam/programmes/${programme}/coverage`);
    // A class's board: the counts of the line it follows; a class that follows a line that meets the floor shows none.
    await openPage(page, `/exam/classes/${follower.id}/curriculum?subject=${wmc}`, ".sl-exam-board-sheet .sl-exam-floor-count");
    assert.equal((await count())[0], "1 legal competence without a competence · 1 without a block in use Coverage");
    await shot(page, "class-sheet");
    await openPage(page, `/exam/classes/${standardClass.id}/curriculum?subject=${wmc}`, ".sl-exam-board-sheet h3");
    assert.equal(await count(), null);
    // From the board to the page.
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, ".sl-exam-board-to-coverage")]);
    await page.waitForSelector(".sl-exam-floor-summary", { visible: true, timeout: 20000 });
    assert.match(page.url(), new RegExp(`/exam/programmes/${programme}/coverage`));
    // And from the page to the board of its programme.
    assert.match(await page.$eval(".sl-exam-floor-to-board", (link) => link.getAttribute("href")), new RegExp(`^/exam/programmes/${programme}(\\?|$)`));
  });

  test("Coverage in the bar's Planning list: with a class chosen its programme's page, the class kept and Planning marked; without a class the first programme's; the change between programmes", async () => {
    const page = teacher.page;
    const { programme, clean, follower } = made;
    await openPage(page, `/exam/classes/${follower.id}`, ".sl-exam-bar");
    assert.equal((await readMenus(page)).planning.entries.find((entry) => entry.name === "coverage").text, "Coverage");
    await chooseInMenu(page, "planning", "coverage");
    await page.waitForSelector(".sl-exam-floor-summary", { visible: true, timeout: 20000 });
    assert.match(page.url(), new RegExp(`/exam/programmes/${programme}/coverage\\?class=${follower.id}$`));
    assert.equal((await readBar(page)).class.chosen, "4XHCT", "the bar still shows the class");
    const menus = await readMenus(page);
    assert.deepEqual([menus.planning.current, menus.planning.entries.filter((entry) => entry.selected).map((entry) => entry.name)], [true, ["coverage"]]);
    // The page's own links keep the bar's choice.
    assert.match(await page.$eval(".sl-exam-floor-to-board", (link) => link.getAttribute("href")), new RegExp(`class=${follower.id}`));
    // Without a class: the first programme by name, in which nothing is below the floor.
    await openPage(page, "/exam/curricula", ".sl-exam-bar");
    await chooseInMenu(page, "planning", "coverage");
    await page.waitForSelector(".sl-exam-floor-summary", { visible: true, timeout: 20000 });
    assert.match(page.url(), new RegExp(`/exam/programmes/${clean}/coverage`));
    assert.deepEqual(await summary(page), { subjects: "0", lines: "0", classes: "0", unfollowed: "0", text: "Nothing is below the floor." });
    assert.deepEqual(await entries(page, made.pos, "followed"), [["Standard", false, {}]], "each subject still names its lines");
    await shot(page, "clean");
    // The change between the programmes.
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.select('[data-focus="programme"]', String(programme))]);
    await page.waitForSelector(".sl-exam-floor-summary.is-below", { visible: true, timeout: 20000 });
    assert.match(page.url(), new RegExp(`/exam/programmes/${programme}/coverage`));
  });

  test("both themes and a phone: every text readable on its ground, the subjects below each other, nothing wider than the screen", async () => {
    const page = admin.page;
    const { programme } = made;
    const before = page.viewport();
    const setDark = (dark) => page.evaluate((on) => document.querySelectorAll("body, #markdown-content").forEach((element) => element.classList.toggle("dark-mode", on)), dark);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 600));
    const parts = [
      ".sl-exam-floor-what",
      ".sl-exam-floor-summary strong",
      ".sl-exam-floor-summary-apart",
      ".sl-exam-floor-subject-head .sl-exam-floor-subject-name",
      ".sl-exam-floor-subject-count",
      ".sl-exam-floor-subject h3",
      ".sl-exam-floor-entry-name",
      ".sl-exam-floor-tag",
      ".sl-exam-floor-entry-facts",
      ".sl-exam-floor-met",
      ".sl-exam-floor-finding h4",
      ".sl-exam-floor-finding p",
      ".sl-exam-floor-legal > li > a",
      ".sl-exam-floor-competences > li",
      ".sl-exam-floor-outside",
      ".sl-exam-floor-unfollowed > summary",
      ".sl-exam-floor-to-board",
      ".sl-exam-board-tile",
    ];
    const faint = () =>
      page.evaluate((list) => {
        const channels = (colour) => colour.match(/[\d.]+/g).map(Number);
        const light = (colour) => {
          const [r, g, b] = channels(colour).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ground = (element) => {
          for (let each = element; each; each = each.parentElement) {
            const colour = getComputedStyle(each).backgroundColor;
            if (channels(colour).length === 3 || channels(colour)[3] === 1) return colour;
          }
          return getComputedStyle(document.body).backgroundColor;
        };
        return list.flatMap((selector) => {
          const found = [...document.querySelectorAll(selector)];
          if (found.length === 0) return [`${selector}: missing`];
          return found.flatMap((element) => {
            const [ink, back] = [light(getComputedStyle(element).color), light(ground(element))];
            const ratio = (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05);
            return ratio >= 4.5 ? [] : [`${selector}: ${ratio.toFixed(2)}`];
          });
        });
      }, parts);
    const open = async () => {
      await openPage(page, `/exam/programmes/${programme}/coverage`, ".sl-exam-floor-summary");
      await page.$$eval(".sl-exam-floor details", (list) => list.forEach((details) => (details.open = true)));
    };
    try {
      await open();
      assert.deepEqual(await faint(), [], "light");
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(), [], "dark");
      await shot(page, "admin-dark");
      await setDark(false);

      await page.setViewport({ width: 390, height: 844 });
      await open();
      const narrow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll(".sl-exam-floor *")].every((element) => element.getBoundingClientRect().right <= window.innerWidth + 1));
      assert.ok(await eventually(narrow, true), "nothing is wider than the screen");
      const tops = await page.$$eval(".sl-exam-floor-subject", (list) => list.map((subject) => [Math.round(subject.getBoundingClientRect().top), Math.round(subject.getBoundingClientRect().bottom)]));
      assert.ok(tops.every(([top], index) => index === 0 || top >= tops[index - 1][1]), "the subjects stand below each other");
      assert.deepEqual(await faint(), [], "a phone, light");
      await shot(page, "phone");
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(), [], "a phone, dark");
      await shot(page, "phone-dark");
      await setDark(false);
    } finally {
      await page.setViewport(before);
    }
  });
});
