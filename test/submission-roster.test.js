/**
 * The roster sync of the submission platform (`submission-roster`), unit by
 * unit: the port of Classroom 50's roster contract against its own shared
 * vectors, migration 036, the Classroom 50 adapter's roster methods against
 * a fake GitHub (round trip, concurrent writes, invite - accept - fold, a
 * tampered invite team, an archived classroom, the token never shown), the
 * plan on rosters shaped like 2627-WMC's, applying it, the automatic runs,
 * the routes and the MCP tool.
 *
 * No browser, no login, no network: every database lives in a temporary
 * directory, GitHub is `test/fake-github.js`, the directory a list in the
 * check. Live Classroom 50 is never touched.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, test } from "node:test";
import express from "express";

import {
  addToRoster,
  asRefusal,
  closeYear,
  ConflictError,
  createClass,
  createCourse,
  createNextClass,
  createYear,
  deleteCourse,
  removeFromRoster,
  setCurrentYear,
} from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { configurePlatform, platform, setPlatform } from "../exam/submission-platform/index.js";
import {
  guardCell,
  inviteTeamName,
  marshalInviteDescription,
  marshalTeamDescription,
  parseRoster,
  stringifyRoster,
} from "../exam/submission-platform/classroom50-roster.js";
import { bindCourse } from "../exam/submissions.js";
import {
  applyPlan,
  applyPreview,
  automaticRun,
  buildPlan,
  normalizeName,
  previewPlan,
  removeLink,
  resetOpenRuns,
  retryRun,
  runOnOpen,
  setRosterDirectory,
  settled,
  startRosterAutoSync,
  syncState,
} from "../exam/roster-sync.js";
import { init } from "../exam/index.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { ToolRefusal } from "../middlewares/mcp/errors.js";
import { enterTeacher } from "./exam-fixtures.js";
import { startFakeGitHub } from "./fake-github.js";

const fixtures = path.join(import.meta.dirname, "fixtures", "classroom50");
const vectors = (name) => JSON.parse(fs.readFileSync(path.join(fixtures, `${name}.json`), "utf8"));
const header = "username,first_name,last_name,email,section,github_id,role";
const org = "2627-WMC";
const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const year2027 = { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
const school = "students.htl-leonding.ac.at";

const temporaryDirs = [];
const openDatabases = [];
const stops = [];
let github;

beforeEach(async () => {
  github = await startFakeGitHub();
  configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url }, { log: { warn: () => {} } });
  resetOpenRuns();
});

afterEach(async () => {
  for (const stop of stops.splice(0)) stop();
  await settled();
  setRosterDirectory(null);
  setPlatform(null);
  await github.close();
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-roster-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

/** A CSV line of `cells`, quoted where a cell needs it. */
const csvLine = (cells) => cells.map((cell) => (/[\r\n",]/.test(cell) || cell.startsWith(" ") || cell.endsWith(" ") ? `"${cell.replace(/"/g, '""')}"` : cell)).join(",");
const csv = (...rows) => `${[header, ...rows.map(csvLine)].join("\n")}\n`;

/** The directory: each student with their school address, unless `email` names another. */
const directoryOf = (students, overrides = {}) =>
  students.map((student) => ({ username: student.username, firstName: student.givenName ?? "", lastName: student.familyName ?? "", email: overrides[student.username] ?? `${student.username}@${school}`, roles: {} }));

/**
 * 2026/27 with the class `name` holding `students`, its course WMC bound to
 * 2627-WMC / `name` whose roster is `roster`, and the directory of the
 * students. Answers `{ db, year, klass, course, people }`.
 */
async function seeded({ name = "4ahif", students, roster = csv(), members = [], directory = {}, classroom = {} } = {}) {
  github.addClassroom(org, name, { roster, members, ...classroom });
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name, students });
  enterTeacher(db, klass.id, "tdent");
  const course = createCourse(db, klass.id, { subject: "WMC", weights });
  await bindCourse(db, course.id, { org, classroom: name });
  const people = directoryOf(students, directory);
  setRosterDirectory(() => people);
  return { db, year, klass, course, people };
}

const groupsOf = (plan) => Object.fromEntries(["link", "invite", "fillIn", "accepted", "resend", "needsYou", "left"].map((group) => [group, plan.lines.filter((line) => line.group === group)]));
const counts = (plan) => Object.fromEntries(Object.entries(groupsOf(plan)).map(([group, lines]) => [group, lines.length]));
const linksOf = (db) => Object.fromEntries(db.prepare("SELECT username, account_id, login, linked_via FROM platform_account ORDER BY username").all().map((row) => [row.username, row]));
const rowsOf = (classroom = "4ahif") => parseRoster(github.roster(org, classroom)).rows;
const team = (classroom, email) => github.teams.get(org)?.get(inviteTeamName(classroom, email));
/** Applies every line of a fresh plan, as a teacher confirming the preview untouched. */
const applyAll = async (db, courseId, options = {}) => applyPlan(db, courseId, { plan: await buildPlan(db, courseId), kind: "manual", by: "tdent", ...options });

// The 27 students of the spec's scenario "A correct roster".
const wmc = Array.from({ length: 27 }, (_, i) => ({ username: `s${String(i + 1).padStart(2, "0")}`, givenName: `Vorname${i + 1}`, familyName: `Nachname${i + 1}` }));
wmc[25] = { username: "s26", givenName: "Jürgen", familyName: "Groß" };
wmc[26] = { username: "s27", givenName: "Anna  Lena", familyName: "Brünner" };

describe("the port of Classroom 50's roster contract", () => {
  test("every shared vector: invite team names and records, team descriptions, the row keep rule, the header rules", () => {
    for (const vector of vectors("invite_vectors").cases) {
      assert.equal(inviteTeamName(vector.classroom, vector.email), vector.slug, vector.why);
      assert.equal(marshalInviteDescription(vector.classroom, vector.email), vector.record, vector.why);
    }
    for (const vector of vectors("team_description_cases").cases) assert.equal(marshalTeamDescription(vector.input), vector.encoded);
    const rows = vectors("roster_row_cases");
    for (const vector of rows.cases) {
      const parsed = parseRoster(`${csvLine(rows.columns)}\n${csvLine(vector.record)}\n`);
      assert.deepEqual(parsed.problems, [], vector.why);
      assert.equal(parsed.rows.length === 1, vector.keep, vector.why);
    }
    for (const vector of vectors("roster_header_cases").cases) {
      const parsed = parseRoster(`${csvLine(vector.header)}\n${csvLine(vector.header.map(() => "x"))}\n`);
      assert.equal(parsed.problems.length === 0, vector.accept, vector.why);
    }
  });

  test("a rewrite keeps extra columns, guards formulas, quotes as Papa does, pads a row one cell short and refuses a broken one", () => {
    const text = 'username,first_name,last_name,email,section,github_id,role,note\nalice,"Ann, Marie",A,a@x,s1,1,student,\'=1+1\nbob,B,B,b@x,,2,student\n';
    const parsed = parseRoster(text);
    assert.deepEqual(parsed.problems, []);
    assert.equal(parsed.rows[0].extra.note, "=1+1", "the guard comes off on read");
    assert.equal(parsed.rows[1].extra.note, "", "a row one cell short is padded");
    assert.equal(stringifyRoster(parsed.rows, parsed.columns), 'username,first_name,last_name,email,section,github_id,role,note\nalice,"Ann, Marie",A,a@x,s1,1,student,\'=1+1\nbob,B,B,b@x,,2,student,\n');
    assert.equal(guardCell("-x"), "'-x");
    assert.equal(stringifyRoster([{ first_name: " Lead", email: "pending@x" }]), `${header}\n,Lead,,pending@x,,,\n`, "cells are trimmed");
    assert.equal(parseRoster(`${header}\na,b\n`).problems.length, 1, "a row short by more than one");
    assert.ok(parseRoster(`${header}\n"open,1\n`).problems.some((problem) => /never closes/.test(problem.message)), "a quote that never closes");
    assert.equal(normalizeName("  GROSS\tJürgen "), "gross jurgen");
    assert.equal(normalizeName("Groß"), "gross");
  });
});

describe("migration 036", () => {
  test("existing courses have no sync row; a link survives the year change and a deleted course; a closed year refuses sync writes; one link per account and per student", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 35));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 36)), { from: 35, to: 36 });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_roster_sync").get().n, 0, "no course was synced");
    assert.equal(syncState(db, course.id).automatic, false);

    const link = db.prepare("INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_via) VALUES ('classroom50', ?, ?, ?, 'x', 'email')");
    link.run("1001", "anna", "anna-gh");
    assert.throws(() => link.run("1001", "ben", "ben-gh"), /UNIQUE|PRIMARY/, "an account is linked once");
    assert.throws(() => link.run("1002", "anna", "anna-2"), /UNIQUE/, "a student is linked once");
    db.prepare("INSERT INTO course_roster_sync (course_id, first_applied_at) VALUES (?, 'x')").run(course.id);

    const next = createYear(db, year2027);
    const fifth = createNextClass(db, next.id, { from: klass.id, students: [{ username: "anna" }], courseIds: [course.id] });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_roster_sync WHERE course_id = ?").get(fifth.courses[0].id).n, 0, "next year's course starts unsynced");
    const spare = createCourse(db, klass.id, { subject: "POS", weights });
    db.prepare("INSERT INTO course_roster_sync (course_id) VALUES (?)").run(spare.id);
    deleteCourse(db, spare.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_roster_sync WHERE course_id = ?").get(spare.id).n, 0, "a deleted course takes its row along");
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(linksOf(db).anna.account_id, "1001", "the link stays");
    const closed = (fn) =>
      assert.throws(
        () => {
          try {
            fn();
          } catch (error) {
            throw asRefusal(error);
          }
        },
        (error) => error instanceof ConflictError && error.key === "exam.errors.years.closed"
      );
    closed(() => db.prepare("UPDATE course_roster_sync SET waiting = 1").run());
    closed(() => db.prepare("DELETE FROM course_roster_sync").run());
    closed(() => db.prepare("INSERT INTO course_roster_sync (course_id) VALUES (?)").run(createCourse(db, klass.id, { subject: "DBI", weights }).id));
    db.prepare("UPDATE platform_account SET login = 'anna-new'").run();
    assert.equal(linksOf(db).anna.login, "anna-new", "a link is no record of the year");
  });
});

describe("the Classroom 50 adapter's roster", () => {
  test("a round trip leaves untouched rows byte for byte; a concurrent write keeps both; an archived classroom refuses; the token is never shown", async () => {
    const roster = 'username,first_name,last_name,email,section,github_id,role,note\nalice,Alice,A,ALICE@x.edu,s1,1,student,"a, b"\nbob,,,,s2,2,student,\'=x\nteach,T,T,t@x,,3,teacher,\n';
    github.addClassroom(org, "4ahif", { roster });
    const adapter = platform();
    const binding = { org, classroom: "4ahif" };
    const read = await adapter.readRoster(binding);
    assert.equal(read.rows.length, 3);
    assert.equal(read.archived, false);
    await adapter.writeRoster(binding, (rows) => {
      rows[1].first_name = "Bob";
      return { rows, result: true };
    });
    const [head, alice, bob, teach] = github.roster(org, "4ahif").split("\n");
    const [oldHead, oldAlice, , oldTeach] = roster.split("\n");
    assert.deepEqual([head, alice, teach], [oldHead, oldAlice, oldTeach], "untouched lines");
    assert.equal(bob, "bob,Bob,,,s2,2,student,'=x");
    assert.match(github.files.get(`${org}/classroom50/4ahif/roster.csv`).message, /^\[Classroom 50\] roster: sync 4ahif \(safeLearn\)$/);

    let once = true;
    github.hooks.beforePut = (key) => {
      if (!once || !key.endsWith("roster.csv")) return;
      once = false;
      github.writeRoster(org, "4ahif", `${github.roster(org, "4ahif")}carol,Carol,C,,,4,student,\n`);
    };
    await adapter.writeRoster(binding, (rows) => ({ rows: [...rows, { username: "", email: "dan@x", role: "student" }], result: true }));
    github.hooks.beforePut = null;
    assert.deepEqual(rowsOf().map((row) => row.username || row.email), ["alice", "bob", "teach", "carol", "dan@x"], "the teacher's row and ours");

    github.writeRoster(org, "4ahif", "first_name,last_name\nA,B\n");
    await assert.rejects(adapter.readRoster(binding), (error) => error.key === "exam.errors.submission.rosterUnreadable");
    github.addClassroom(org, "5ahif", { active: false });
    await assert.rejects(adapter.writeRoster({ org, classroom: "5ahif" }, (rows) => ({ rows, result: 1 })), (error) => error.key === "exam.errors.submission.classroomArchived");
    await assert.rejects(adapter.inviteByEmail({ org, classroom: "5ahif" }, "x@y"), (error) => error.key === "exam.errors.submission.classroomArchived");

    github.hooks.fail = 500;
    const failure = await adapter.readRoster(binding).catch((error) => error);
    assert.equal(failure.key, "exam.errors.submission.githubFailed");
    assert.equal(JSON.stringify(failure).includes(github.token) || String(failure.message).includes(github.token), false, "the token is never in an error");
  });

  test("invite, accept, fold: the invite team is secret, holds no teacher, carries the record, and is deleted after the roster commit", async () => {
    const students = [{ username: "neu", givenName: "Nina", familyName: "Neu" }];
    const { db, course } = await seeded({ students });
    const plan = await buildPlan(db, course.id);
    assert.deepEqual(counts(plan), { link: 0, invite: 1, fillIn: 0, accepted: 0, resend: 0, needsYou: 0, left: 0 });
    await applyAll(db, course.id);
    const email = `neu@${school}`;
    const invite = team("4ahif", email);
    assert.equal(invite.privacy, "secret");
    assert.equal(invite.members.length, 0, "the bot account dropped itself");
    assert.equal(invite.description, marshalInviteDescription("4ahif", email));
    const [invitation] = github.invitations.get(org);
    assert.equal(invitation.email, email);
    assert.deepEqual(invitation.team_ids, [github.teams.get(org).get("classroom50-4ahif").id, invite.id]);
    assert.deepEqual(rowsOf().map((row) => [row.username, row.first_name, row.last_name, row.email, row.github_id, row.role]), [["", "Nina", "Neu", email, "", "student"]]);
    assert.equal(syncState(db, course.id).students.neu.state, "invited");

    github.accept(org, email, { id: 4242, login: "nina-gh" });
    const second = await buildPlan(db, course.id);
    assert.deepEqual(counts(second), { link: 0, invite: 0, fillIn: 0, accepted: 1, resend: 0, needsYou: 0, left: 0 });
    github.requests.length = 0;
    await applyAll(db, course.id);
    assert.deepEqual(rowsOf().map((row) => [row.username, row.github_id, row.email]), [["nina-gh", "4242", email]]);
    assert.deepEqual([linksOf(db).neu.account_id, linksOf(db).neu.linked_via], ["4242", "invite"]);
    assert.equal(team("4ahif", email), undefined, "the invite team is gone");
    const order = github.requests.map((request) => `${request.method} ${request.path}`);
    const put = order.findIndex((line) => line.startsWith("PUT") && line.endsWith("roster.csv"));
    const del = order.findIndex((line) => line === `DELETE /orgs/${org}/teams/${inviteTeamName("4ahif", email)}`);
    assert.ok(put >= 0 && del > put, "the team is deleted after the roster commit");
    assert.deepEqual(syncState(db, course.id).students.neu, { state: "linked", login: "nina-gh" });
  });

  test("a tampered invite team is left standing and folds nothing", async () => {
    const students = [{ username: "neu", givenName: "Nina", familyName: "Neu" }];
    const { db, course } = await seeded({ students });
    await applyAll(db, course.id);
    const email = `neu@${school}`;
    github.accept(org, email, { id: 4242, login: "nina-gh" });
    team("4ahif", email).description = marshalInviteDescription("4ahif", "someone@else.at");
    const plan = await buildPlan(db, course.id);
    assert.equal(groupsOf(plan).accepted.length, 0);
    assert.equal(groupsOf(plan).resend.length + groupsOf(plan).invite.length, 1, "the pending row has no invitation any more");
    assert.ok(team("4ahif", email), "the team stays");
  });
});

/** The roster of `wmc` as Gerald keeps it: 25 rows with the school address in mixed case, 2 with names only, a teacher row. */
function correctRoster() {
  const rows = wmc.slice(0, 25).map((student, i) => [`gh-${student.username}`, "", "", i % 2 ? `${student.username.toUpperCase()}@Students.HTL-Leonding.ac.at` : ` ${student.username}@${school} `, "", String(1001 + i), "student"]);
  rows.push(["gh-s26", "GROSS", "Jurgen", "", "", "1026", "student"]);
  rows.push(["gh-s27", "Anna Lena", "Brunner", "s27@htblaleonding.onmicrosoft.com", "", "1027", "student"]);
  rows.push(["teacher1", "Gerald", "U", "g@htl-leonding.ac.at", "", "77", "teacher"]);
  return csv(...rows);
}

describe("the sync plan", () => {
  test("a correct roster: every row links, 25 by e-mail and 2 by name, names and e-mails are filled in, nothing to invite, nothing for the teacher", async () => {
    const { db, course } = await seeded({ students: wmc, roster: correctRoster() });
    const before = github.roster(org, "4ahif");
    const requests = github.requests.length;
    const plan = await buildPlan(db, course.id);
    const groups = groupsOf(plan);
    assert.equal(groups.link.length, 27);
    assert.deepEqual([groups.link.filter((line) => line.via === "email").length, groups.link.filter((line) => line.via === "name").length], [25, 2]);
    assert.equal(groups.fillIn.length, 27, "every row lacks a name or the school address");
    assert.deepEqual([groups.invite.length, groups.needsYou.length, groups.left.length, groups.resend.length], [0, 0, 0, 0]);
    assert.ok(plan.lines.every((line) => line.username !== "teacher1" && line.row?.login !== "teacher1"), "the teacher row is never listed");
    assert.equal(github.roster(org, "4ahif"), before, "the plan writes nothing");
    assert.ok(github.requests.slice(requests).every((request) => request.method === "GET"), "only reads");
    assert.equal(Object.keys(linksOf(db)).length, 0, "and links nobody");

    await applyAll(db, course.id);
    assert.equal(Object.keys(linksOf(db)).length, 27);
    const rows = rowsOf();
    assert.equal(rows.length, 28, "no row added, none removed");
    const s27 = rows.find((row) => row.username === "gh-s27");
    assert.deepEqual([s27.first_name, s27.last_name, s27.email], ["Anna  Lena", "Brünner", `s27@${school}`]);
    assert.deepEqual(rows.find((row) => row.username === "teacher1"), { ...parseRoster(correctRoster()).rows[27], line: 29 }, "the teacher row is untouched");
    const again = await buildPlan(db, course.id);
    assert.deepEqual(counts(again), { link: 0, invite: 0, fillIn: 0, accepted: 0, resend: 0, needsYou: 0, left: 0 }, "a second sync has nothing to do");
    assert.deepEqual(syncState(db, course.id).counts, { linked: 27, invited: 0, expired: 0, missing: 0, waiting: 0 });
    assert.equal(syncState(db, course.id).automatic, true);
  });

  test("two students with the same name: the row waits for the teacher with both; the pick links it", async () => {
    const students = [
      { username: "jhuber1", givenName: "Julia", familyName: "Huber" },
      { username: "jhuber2", givenName: "Julia", familyName: "Huber" },
    ];
    const { db, course } = await seeded({ students, roster: csv(["gh-julia", "Julia", "Huber", "", "", "501", "student"]) });
    const plan = await buildPlan(db, course.id);
    const [line] = groupsOf(plan).needsYou;
    assert.deepEqual([line.reason, line.candidates.sort(), line.pickable], ["ambiguous", ["jhuber1", "jhuber2"], true]);
    assert.equal(groupsOf(plan).invite.length, 2, "neither is in the classroom yet");
    const outcome = await applyPlan(db, course.id, { plan, untick: groupsOf(plan).invite.map((invite) => invite.id), picks: { [line.id]: "jhuber2" }, by: "tdent" });
    assert.deepEqual(outcome.changed, []);
    assert.deepEqual([linksOf(db).jhuber2.account_id, linksOf(db).jhuber2.linked_via], ["501", "pick"]);
    assert.equal(github.invitations.get(org)?.length ?? 0, 0, "unticked invitations are not sent");
  });

  test("a pending row, a leaver, an account claimed twice, a link from last year, a student without a school address", async () => {
    const students = [
      { username: "anna", givenName: "Anna", familyName: "A" },
      { username: "ben", givenName: "Ben", familyName: "B" },
      { username: "cleo", givenName: "Cleo", familyName: "C" },
      { username: "dora", givenName: "Dora", familyName: "D" },
      { username: "emil", givenName: "Emil", familyName: "E" },
    ];
    const roster = csv(
      ["", "", "", `cleo@${school}`, "", "", "student"],
      ["gh-anna", "", "", `ben@${school}`, "", "601", "student"],
      ["gh-dora", "Dora", "D", `dora@${school}`, "", "603", "student"],
      ["gh-fritz", "Fritz", "F", "", "", "604", "student"]
    );
    const { db, course, klass } = await seeded({ students: [...students, { username: "fritz", givenName: "Fritz", familyName: "F" }], roster, directory: { emil: "" } });
    removeFromRoster(db, klass.id, "fritz");
    const insert = db.prepare("INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_via) VALUES ('classroom50', ?, ?, ?, 'x', 'email')");
    insert.run("601", "anna", "gh-anna");
    insert.run("603", "dora", "gh-dora");
    insert.run("604", "fritz", "gh-fritz");
    github.invitations.set(org, [{ id: 1, email: `cleo@${school}`, login: null, created_at: "2026-12-01T00:00:00Z", team_ids: [] }]);
    const plan = await buildPlan(db, course.id);
    const groups = groupsOf(plan);
    assert.deepEqual(groups.needsYou.map((line) => [line.reason, line.candidates]).sort(), [["claimedTwice", ["anna", "ben"]], ["noSchoolEmail", []]]);
    assert.deepEqual(groups.left.map((line) => line.username), ["fritz"]);
    assert.equal(groups.link.length, 0, "dora is linked from before, without matching");
    assert.equal(groups.fillIn.length, 0);
    assert.deepEqual(plan.students.cleo, { state: "invited" }, "the pending row with its invitation");
    assert.deepEqual(plan.students.dora, { state: "linked", login: "gh-dora" });
    assert.deepEqual(groups.invite.map((line) => line.username), [], "ben's address is on anna's row, emil has none");
    const rosterBefore = github.roster(org, "4ahif");
    await applyAll(db, course.id);
    assert.equal(github.roster(org, "4ahif"), rosterBefore, "nothing about the leaver or the conflict changes");
    assert.equal(linksOf(db).fritz.account_id, "604", "the leaver's link stays");
  });

  test("an expired invitation is offered again; a link can be removed and the row matches again; a changed login is refreshed", async () => {
    const students = [
      { username: "anna", givenName: "Anna", familyName: "A" },
      { username: "ben", givenName: "Ben", familyName: "B" },
    ];
    const { db, course } = await seeded({ students, roster: csv(["gh-anna", "Anna", "A", `anna@${school}`, "", "701", "student"]) });
    await applyAll(db, course.id);
    github.expire(org, `ben@${school}`);
    const plan = await buildPlan(db, course.id);
    assert.deepEqual(groupsOf(plan).resend.map((line) => line.username), ["ben"]);
    assert.deepEqual(plan.students.ben, { state: "expired" });
    await applyAll(db, course.id);
    assert.equal(github.invitations.get(org).length, 1, "a new invitation");
    assert.equal(github.failedInvitations.get(org).length, 0, "the expired one dismissed");

    github.writeRoster(org, "4ahif", github.roster(org, "4ahif").replace("gh-anna", "anna-renamed"));
    await buildPlan(db, course.id).then((fresh) => applyPlan(db, course.id, { plan: fresh, untick: fresh.lines.map((line) => line.id) }));
    assert.equal(linksOf(db).anna.login, "anna-renamed");
    removeLink(db, course.id, "anna");
    assert.equal(linksOf(db).anna, undefined);
    assert.deepEqual(groupsOf(await buildPlan(db, course.id)).link.map((line) => [line.username, line.via]), [["anna", "email"]]);
    assert.throws(() => removeLink(db, course.id, "stranger"), /not linked|noLink|stranger/);
  });

  test("a stale preview: a line changed since reports back and is not applied; the directory not loaded refuses the plan", async () => {
    const students = [{ username: "anna", givenName: "Anna", familyName: "A" }];
    const { db, course } = await seeded({ students, roster: csv(["gh-anna", "", "", `anna@${school}`, "", "801", "student"]) });
    const plan = await buildPlan(db, course.id);
    github.writeRoster(org, "4ahif", csv(["gh-anna", "Ann", "", `anna@${school}`, "", "801", "student"]));
    const outcome = await applyPlan(db, course.id, { plan });
    assert.deepEqual(outcome.changed.sort(), ["fillIn:801", "link:801"]);
    assert.equal(Object.keys(linksOf(db)).length, 0);
    await assert.rejects(buildPlan(db, course.id, { people: null }), (error) => error.key === "exam.errors.submission.directoryUnavailable");
  });
});

describe("the automatic runs", () => {
  test("nothing before the first apply; a student who joins is invited; GitHub down records the error and the retry invites", async () => {
    const students = [{ username: "anna", givenName: "Anna", familyName: "A" }];
    const { db, course, klass, people } = await seeded({ students, roster: csv(["gh-anna", "Anna", "A", `anna@${school}`, "", "901", "student"]) });
    stops.push(startRosterAutoSync(db));
    people.push({ username: "ben", firstName: "Ben", lastName: "B", email: `ben@${school}`, roles: {} });
    addToRoster(db, klass.id, { username: "ben", givenName: "Ben", familyName: "B" });
    await settled();
    assert.equal(github.invitations.get(org)?.length ?? 0, 0, "never synced by a teacher: nothing is sent");

    removeFromRoster(db, klass.id, "ben");
    await settled();
    await applyAll(db, course.id, { untick: [] });
    removeFromRoster(db, klass.id, "anna");
    await settled();
    assert.equal(rowsOf().some((row) => row.username === "gh-anna"), true, "a leaver's row stays");

    people.push({ username: "cleo", firstName: "Cleo", lastName: "C", email: `cleo@${school}`, roles: {} });
    addToRoster(db, klass.id, { username: "cleo", givenName: "Cleo", familyName: "C" });
    await settled();
    assert.ok(github.invitations.get(org).some((invitation) => invitation.email === `cleo@${school}`), "the joiner is invited without a click");
    assert.deepEqual(syncState(db, course.id).students.cleo, { state: "invited" });
    assert.equal(syncState(db, course.id).lastRunKind, "auto");

    github.hooks.unreachable = true;
    people.push({ username: "dora", firstName: "Dora", lastName: "D", email: `dora@${school}`, roles: {} });
    const roster = addToRoster(db, klass.id, { username: "dora", givenName: "Dora", familyName: "D" });
    assert.ok(roster.some((entry) => entry.username === "dora"), "the roster change stands");
    await settled();
    assert.equal(syncState(db, course.id).error.key, "exam.errors.submission.unreachable");
    github.hooks.unreachable = false;
    const state = await retryRun(db, course.id);
    assert.equal(state.error, null);
    assert.ok(github.invitations.get(org).some((invitation) => invitation.email === `dora@${school}`), "the retry invites");
  });

  test("name matches and resends wait for the teacher; opening the panel runs at most every five minutes; one run at a time", async () => {
    const students = [
      { username: "anna", givenName: "Anna", familyName: "A" },
      { username: "ben", givenName: "Ben", familyName: "B" },
    ];
    const { db, course, klass, people } = await seeded({ students, roster: csv(["gh-anna", "Anna", "A", `anna@${school}`, "", "951", "student"]) });
    await applyAll(db, course.id);
    github.expire(org, `ben@${school}`);
    github.writeRoster(org, "4ahif", `${github.roster(org, "4ahif")}gh-x,Ben,B,,,952,student\n`);
    await automaticRun(db, course.id);
    assert.equal(linksOf(db).ben, undefined, "no link by name");
    assert.equal(github.invitations.get(org).length, 0, "no resend");
    assert.ok(syncState(db, course.id).waiting >= 1, "they wait");

    assert.ok(await runOnOpen(db, course.id), "the first opening runs");
    assert.equal(await runOnOpen(db, course.id), null, "the second within five minutes does not");

    const adapter = platform();
    const read = adapter.readRoster;
    let running = 0;
    let most = 0;
    adapter.readRoster = async (...args) => {
      running += 1;
      most = Math.max(most, running);
      try {
        return await read(...args);
      } finally {
        running -= 1;
      }
    };
    stops.push(startRosterAutoSync(db));
    for (const username of ["cleo", "dora", "emil"]) {
      people.push({ username, firstName: username, lastName: "X", email: `${username}@${school}`, roles: {} });
      addToRoster(db, klass.id, { username, givenName: username, familyName: "X" });
    }
    await settled();
    adapter.readRoster = read;
    assert.equal(most, 1, "one run at a time");
    assert.equal(github.invitations.get(org).length, 3, "every joiner invited once");
  });
});

// ------------------------------------------------------------------ routes and MCP

async function served() {
  const dbPath = temporaryPath();
  const keys = ["EXAM_DB_PATH", "SCHOOL_PERIODS", "SUBMISSION_PLATFORM", "CLASSROOM50_TOKEN", "CLASSROOM50_API_URL"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.EXAM_DB_PATH = dbPath;
  delete process.env.SCHOOL_PERIODS;
  Object.assign(process.env, { SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url });
  const originalLog = console.log;
  console.log = () => {};
  let started;
  try {
    started = await init({ startPage: () => "/index.html", renderHandout: async () => "<p></p>" });
  } finally {
    console.log = originalLog;
  }
  assert.equal(started.active, true, started.reason);
  const { db } = openDatabase(dbPath);
  openDatabases.push(db);
  // The teacher check reads the session's attributes; every local server (the app, the fake GitHub) is asked for real.
  const realFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (String(url).startsWith("http://127.0.0.1")) return realFetch(url, options);
    return { ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) };
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    const username = req.get("X-As");
    req.user = {
      name: username,
      preferred_username: username,
      accessToken: "access-token",
      accessTokenDecoded: { preferred_username: username, exp: Date.now() / 1000 + 3600 },
      keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
      rolesCalculated: JSON.stringify(Object.fromEntries((req.get("X-Role") ?? "").split(",").filter(Boolean).map((role) => [role, true]))),
    };
    next();
  });
  app.use("/exam", started.router);
  app.use((req, res) => res.status(404).send("UNMATCHED"));
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/exam`;
  const ask = async (url, as, roles, { method = "GET", body } = {}) => {
    const answer = await realFetch(`${base}${url}`, {
      method,
      headers: { "X-As": as, "X-Role": roles, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await answer.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // A page.
    }
    return { status: answer.status, text, json };
  };
  const close = async () => {
    await new Promise((resolve) => server.close(resolve));
    global.fetch = realFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return { db, ask, close };
}

describe("the routes of the roster sync", () => {
  test("a course teacher previews, applies, reads the state and removes a link; students, student view and other classes get nothing", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const students = [
        { username: "anna", givenName: "Anna", familyName: "A" },
        { username: "ben", givenName: "Ben", familyName: "B" },
      ];
      github.addClassroom(org, "4ahif", { roster: csv(["gh-anna", "", "", `ANNA@${school}`, "", "1101", "student"]) });
      const year = createYear(db, year2026);
      const klass = createClass(db, year.id, { name: "4ahif", students });
      enterTeacher(db, klass.id, "tdent");
      const course = createCourse(db, klass.id, { subject: "WMC", weights });
      setRosterDirectory(() => directoryOf(students));
      const base = `/api/courses/${course.id}/submission/roster`;
      assert.equal((await ask(base, "tdent", "teacher")).status, 404, "an unbound course has no roster sync");
      await bindCourse(db, course.id, { org, classroom: "4ahif" });

      for (const [as, roles, expected] of [
        ["anna", "student", 403],
        ["tdent", "student", 403],
        ["fremd", "teacher", 404],
      ]) {
        const answer = await ask(`${base}/plan`, as, roles, { method: "POST" });
        assert.equal(answer.status, expected, `${as} as ${roles} asks for the plan`);
        assert.equal(answer.text.includes("gh-anna") || answer.text.includes(school), false, "nothing of the roster leaks");
        assert.equal((await ask(base, as, roles)).status, expected, `${as} reads the state`);
        assert.equal((await ask(`${base}/links/anna`, as, roles, { method: "DELETE" })).status, expected, `${as} removes a link`);
      }

      const state = await ask(base, "tdent", "teacher");
      assert.equal(state.status, 200);
      assert.equal(state.json.automatic, false);
      const requests = github.requests.filter((request) => request.method !== "GET").length;
      const preview = await ask(`${base}/plan`, "tdent", "teacher", { method: "POST" });
      assert.equal(preview.status, 200, preview.text);
      assert.equal(github.requests.filter((request) => request.method !== "GET").length, requests, "the preview writes nothing");
      assert.deepEqual([preview.json.groups.link.length, preview.json.groups.invite.length, preview.json.groups.fillIn.length], [1, 1, 1]);
      assert.equal(preview.json.groups.link[0].via, "email");

      const stale = await ask(`${base}/apply`, "tdent", "teacher", { method: "POST", body: { planId: "nope" } });
      assert.equal(stale.status, 409, "an unknown plan");
      assert.equal((await ask(`${base}/apply`, "tdent2", "teacher", { method: "POST", body: { planId: preview.json.planId } })).status, 404, "another teacher's plan is not theirs");

      github.writeRoster(org, "4ahif", csv(["gh-anna", "Ann", "", `ANNA@${school}`, "", "1101", "student"]));
      const applied = await ask(`${base}/apply`, "tdent", "teacher", { method: "POST", body: { planId: preview.json.planId, untick: [], picks: {} } });
      assert.equal(applied.status, 200, applied.text);
      assert.deepEqual(applied.json.changed.sort(), ["fillIn:1101", "link:1101"], "the changed lines report back");
      assert.equal(applied.json.applied.invite, 1);
      assert.equal(applied.json.state.automatic, true);
      assert.equal((await ask(`${base}/apply`, "tdent", "teacher", { method: "POST", body: { planId: preview.json.planId } })).status, 409, "a plan is applied once");

      const again = await ask(`${base}/plan`, "tdent", "teacher", { method: "POST" });
      const done = await ask(`${base}/apply`, "tdent", "teacher", { method: "POST", body: { planId: again.json.planId } });
      assert.equal(done.json.state.students.anna.state, "linked");
      assert.equal(done.json.state.students.anna.login, "gh-anna");
      const removed = await ask(`${base}/links/anna`, "tdent", "teacher", { method: "DELETE" });
      assert.equal(removed.status, 200);
      assert.equal(removed.json.students.anna.state, "missing");

      github.hooks.unreachable = true;
      const failed = await ask(`${base}/retry`, "tdent", "teacher", { method: "POST" });
      assert.equal(failed.json.error.key, "exam.errors.submission.unreachable");
      assert.match(failed.json.error.message, /could not be reached/);
      assert.equal(failed.text.includes(github.token), false, "the token is never shown");
      github.hooks.unreachable = false;

      const next = createYear(db, year2027);
      setCurrentYear(db, next.id);
      closeYear(db, year.id, "2027-08-01");
      assert.equal((await ask(`${base}/plan`, "tdent", "teacher", { method: "POST" })).status, 409, "a closed year");
      assert.equal((await ask(base, "tdent", "teacher")).status, 200, "its state can still be read");
    } finally {
      await app.close();
    }
  });
});

/** Claims of an active token of the MCP client. */
const mcpTeacher = { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.now() / 1000) + 300, preferred_username: "tdent", name: "tdent", ldap: "CN=Teacher Dent,OU=Teachers,DC=example" };

function caller(tools) {
  return (name, args = {}) => {
    const tool = tools.find((candidate) => candidate.name === name);
    assert.ok(tool, `there is a tool ${name}`);
    return tool.handler(args, { req: (views) => mcpRequestFor(mcpTeacher, views), claims: mcpTeacher });
  };
}

describe("the MCP tool of the roster sync", () => {
  test("sync_roster returns the plan, then applies it with a pick for a Needs-you row; absent without the roster capability", async () => {
    const students = [
      { username: "jhuber1", givenName: "Julia", familyName: "Huber" },
      { username: "jhuber2", givenName: "Julia", familyName: "Huber" },
    ];
    const { db, course } = await seeded({ students, roster: csv(["gh-julia", "Julia", "Huber", "", "", "1201", "student"], ["gh-x", "", "", `jhuber1@${school}`, "", "1202", "student"]) });
    const call = caller(examTools(db));
    const plan = await call("sync_roster", { courseId: course.id });
    assert.ok(plan.planId);
    const [needs] = plan.groups.needsYou;
    assert.equal(needs.reason, "ambiguous");
    const outcome = await call("sync_roster", { courseId: course.id, apply: true, planId: plan.planId, picks: { [needs.id]: "jhuber2" } });
    assert.equal(outcome.applied.link, 2, "the e-mail match and the pick");
    assert.deepEqual([linksOf(db).jhuber1.account_id, linksOf(db).jhuber2.account_id], ["1202", "1201"]);
    await assert.rejects(call("sync_roster", { courseId: course.id, apply: true }), (error) => error instanceof ToolRefusal);

    const adapter = platform();
    setPlatform({ ...adapter, capabilities: new Set(["assignments"]) });
    assert.equal(examTools(db).some((tool) => tool.name === "sync_roster"), false);
    setPlatform(adapter);
  });
});

test("previewPlan and applyPreview keep a plan per session", async () => {
  const students = [{ username: "anna", givenName: "Anna", familyName: "A" }];
  const { db, course } = await seeded({ students });
  const view = await previewPlan(db, course.id, "session-1");
  assert.equal(view.groups.invite.length, 1);
  await assert.rejects(applyPreview(db, course.id, "session-2", { planId: view.planId }), (error) => error.key === "exam.errors.submission.planExpired");
  const outcome = await applyPreview(db, course.id, "session-1", { planId: view.planId });
  assert.equal(outcome.applied.invite, 1);
});

describe("the instance's own account", () => {
  test("the bot's row is skipped like a teacher's, never offered for a pick, and a link to it counts as none", async () => {
    const students = [{ username: "anna", givenName: "Anna", familyName: "Berger" }];
    const { db, course } = await seeded({
      students,
      roster: csv(["boterainer", "", "", "", "", "900001", "student"], ["gh-anna", "", "", `anna@${school}`, "", "100001", "student"]),
    });
    const plan = await buildPlan(db, course.id);
    assert.equal(counts(plan).needsYou, 0, "the bot's row waits for nobody");
    assert.equal(plan.counts.waiting, 1, "only anna's link waits");
    assert.ok(!plan.lines.some((line) => line.row?.login === "boterainer"), "no line names the bot");

    // A link made to the bot by a mistaken pick before this fix: the plan reads anna as not linked and links her row.
    db.prepare("INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_via) VALUES ('classroom50', '900001', 'anna', 'boterainer', 'x', 'pick')").run();
    const again = await buildPlan(db, course.id);
    assert.notEqual(again.students.anna?.state, "linked", "a link to the bot is none");
    assert.equal(groupsOf(again).link.length, 1);
    await applyAll(db, course.id);
    assert.equal(linksOf(db).anna.login, "gh-anna", "applying drops the link to the bot and links anna's own row");
  });
});
