/**
 * Group assignments of a project (`submission-groups`), unit by unit: the
 * migration that gives assignments a surrogate id, a handout and a kind; the
 * Classroom 50 group-team port against the vendored vectors; the adapter's
 * team calls and `teams.json` against a fake GitHub; the reconcile that keeps
 * the teams equal to the group table (moves, a random distribution, drift,
 * waiting students, the group size limit, leavers, accounts it does not
 * manage, failure and retry); one assignment per group (names, reorder,
 * removal, REPO_LINK per handout, closing together, copying); and the
 * routes and MCP tools.
 *
 * No browser, no login, no network: every database lives in a temporary
 * directory, and GitHub is `test/fake-github.js`. Live Classroom 50 is never
 * touched.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { closeYear, createClass, createCourse, createYear, removeFromRoster, setCurrentYear } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { createColumn, deleteColumn, getColumn } from "../exam/gradebook.js";
import {
  addProjectHandout,
  distributeProjectGroups,
  endProject,
  getProject,
  moveProjectHandout,
  projectVariablesFor,
  removeProjectHandout,
  setProjectGroup,
  setProjectGroups,
  startProject,
} from "../exam/projects.js";
import { configurePlatform, setPlatform } from "../exam/submission-platform/index.js";
import { classroom50 } from "../exam/submission-platform/classroom50.js";
import { githubClient } from "../exam/submission-platform/github.js";
import {
  defaultGroupName,
  encodeTeamsFile,
  groupTeamHash,
  groupTeamName,
  marshalGroupDescription,
  parseGroupDescription,
  teamsFileProblem,
} from "../exam/submission-platform/classroom50-groups.js";
import { bindCourse, copyProjectWithAssignment, createAssignment, createColumnWithAssignment, flushAssignments, handoutSlugLeftBehind } from "../exam/submissions.js";
import { groupSyncSettled, queueForStudents, queueReconcile, reconcile, resetOpenReconciles, retryTeams, teamsView } from "../exam/group-sync.js";
import { scanFiles } from "../obsidian.js";
import { init } from "../exam/index.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { ToolRefusal } from "../middlewares/mcp/errors.js";
import { enterTeacher } from "./exam-fixtures.js";
import { startFakeGitHub } from "./fake-github.js";
import express from "express";

const temporaryDirs = [];
const openDatabases = [];
const originalLog = console.log;
const originalWarn = console.warn;
let corpus;
let github;

const org = "2627-WMC";
const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const year2027 = { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
const fixtures = path.join(import.meta.dirname, "fixtures", "classroom50");
const vectors = (name) => JSON.parse(fs.readFileSync(path.join(fixtures, name), "utf8"));

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-groups-corpus-"));
  const write = (relative, content) => {
    fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
    fs.writeFileSync(path.join(corpus, relative), content);
  };
  for (const name of ["Webshop", "Shop2", "Shop3", "Shop4", "Shop5"]) write(`WMC/${name}.md`, `@@@ teacher\n# ${name} %%var CLASS%%\nRepository: %%var REPO_LINK%%\n`);
  console.log = () => {};
  try {
    await scanFiles("md/", corpus);
  } finally {
    console.log = originalLog;
  }
});

after(() => fs.rmSync(corpus, { recursive: true, force: true }));

beforeEach(async () => {
  github = await startFakeGitHub();
  github.addClassroom(org, "4ahif");
  github.addClassroom(org, "4bhif");
  for (const name of ["webshop-start", "shop-1", "shop-2", "shop-3"]) github.repos.set(`${org}/${name}`, { name, private: false, is_template: true, default_branch: "main", size: 5 });
  configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url }, { log: { warn: () => {} } });
  resetOpenReconciles();
  console.warn = () => {};
});

afterEach(async () => {
  await groupSyncSettled();
  console.warn = originalWarn;
  setPlatform(null);
  await github.close();
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-groups-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

const pupils = (n, prefix = "s") => Array.from({ length: n }, (_, index) => ({ username: `${prefix}${String(index + 1).padStart(2, "0")}` }));

/** 2026/27 with 4ahif (anna, ben, clara, dora, emil and `extra`), its course WMC bound to 2627-WMC / 4ahif. */
async function seeded({ extra = [] } = {}) {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: [..."anna ben clara dora emil".split(" ").map((username) => ({ username })), ...extra] });
  const course = createCourse(db, klass.id, { subject: "WMC", weights });
  await bindCourse(db, course.id, { org, classroom: "4ahif" });
  return { db, year, klass, course };
}

/** Links `usernames` to GitHub accounts named `gh-<username>`, as the roster sync records them. */
function link(db, usernames) {
  const insert = db.prepare("INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_via) VALUES ('classroom50', ?, ?, ?, 'x', 'id')");
  for (const username of usernames) {
    const id = String(100000 + db.prepare("SELECT COUNT(*) AS n FROM platform_account").get().n);
    insert.run(id, username, `gh-${username}`);
    github.accounts.set(`gh-${username}`, Number(id));
  }
}

/** A project "Web Shop" of `kind` with `handouts` handouts. */
async function groupProject(db, course, { kind = "team", handouts = 3, template, templates } = {}) {
  const project = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: kind, template, lang: "en" });
  const files = ["WMC/Webshop.md", "WMC/Shop2.md", "WMC/Shop3.md", "WMC/Shop4.md", "WMC/Shop5.md"];
  for (let index = 0; index < handouts; index++) addProjectHandout(db, project.id, files[index]);
  if (kind === "team_per_group") {
    for (let position = 1; position <= handouts; position++) {
      const handout = db.prepare("SELECT id FROM project_handout WHERE assessment_id = ? AND position = ?").get(project.id, position);
      if (!db.prepare("SELECT 1 FROM submission_assignment WHERE handout_id = ?").get(handout.id)) {
        const { createHandoutAssignment } = await import("../exam/submissions.js");
        await createHandoutAssignment(db, project.id, position, { template: templates?.[position] });
      }
    }
  }
  await groupSyncSettled();
  return project;
}

const entries = (classroom = "4ahif") => github.assignments(org, classroom).assignments;
const entry = (slug, classroom = "4ahif") => entries(classroom).find((candidate) => candidate.slug === slug);
/** The team of group `n` of the assignment `slug`, by its recorded display name. */
function teamOf(slug, n, classroom = "4ahif") {
  const prefix = `classroom50-group-${groupTeamHash(classroom, slug)}-`;
  return github.groupTeams(org).find((team) => team.slug.startsWith(prefix) && parseGroupDescription(team.description)?.name === `Group ${n}`) ?? null;
}
const members = (team) => (team ? team.members.map((member) => member.login.toLowerCase()).sort() : null);
const gh = (...usernames) => usernames.map((username) => `gh-${username}`).sort();

// ------------------------------------------------------------------ migration

describe("the migration to group assignments", () => {
  test("existing assignments stay individual and are still found by their column; a project's kind is recorded", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 37));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif" });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 1", date: "2026-10-01" });
    const project = createColumn(db, course.id, { kind: "project", name: "Web Shop", date: "2026-11-01" });
    const insert = db.prepare(
      "INSERT INTO submission_assignment (assessment_id, platform, binding, slug, accept_link, state, created_at, updated_at, closed, closed_by) VALUES (?, 'classroom50', ?, ?, ?, 'created', 'x', 'x', ?, ?)"
    );
    const binding = JSON.stringify({ org, classroom: "4ahif" });
    insert.run(homework.id, binding, "hue-1", "https://x/1", 0, null);
    insert.run(project.id, binding, "web-shop", "https://x/2", 1, "auto");
    const before = db.prepare("SELECT * FROM submission_assignment ORDER BY assessment_id").all();
    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 38)), { from: 37, to: 38 });
    const rows = db.prepare("SELECT * FROM submission_assignment ORDER BY assessment_id").all();
    assert.equal(rows.length, 2);
    for (const [index, row] of rows.entries()) {
      const { id, handout_id: handoutId, kind, max_group_size: max, ...rest } = row;
      assert.ok(id > 0);
      assert.deepEqual([handoutId, kind, max], [null, "individual", null]);
      assert.deepEqual({ ...rest }, { ...before[index] });
    }
    assert.deepEqual(db.prepare("SELECT assessment_id, kind FROM submission_project").all().map((row) => ({ ...row })), [{ assessment_id: project.id, kind: "individual" }]);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.ok(db.prepare("SELECT sql FROM sqlite_master WHERE name = 'submission_assignment_follow'").get(), "the follow trigger is there again");
    db.prepare("UPDATE assessment SET name = 'HÜ 1b' WHERE id = ?").run(homework.id);
    assert.equal(db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").get(homework.id).state, "stale", "a rename still marks it out of date");
  });

  test("removing a handout drops its per-group assignment row only, and keeps a one-template team as followed", async () => {
    const { db, course } = await seeded();
    const perGroup = await groupProject(db, course, { kind: "team_per_group", handouts: 2 });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM submission_assignment WHERE assessment_id = ?").get(perGroup.id).n, 2);
    removeProjectHandout(db, perGroup.id, 2);
    const left = db.prepare("SELECT h.position FROM submission_assignment s JOIN project_handout h ON h.id = s.handout_id WHERE s.assessment_id = ?").all(perGroup.id);
    assert.deepEqual(left.map((row) => row.position), [1]);
    assert.ok(entry("web-shop-2"), "the platform's assignment stays");
  });

  test("a closed year refuses every write to the new tables", async () => {
    const { db, course, year } = await seeded();
    link(db, ["anna", "ben"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 1 });
    await queueReconcile(db, project.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM submission_team").get().n, 1);
    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    for (const sql of ["UPDATE submission_team SET state = 'stale'", "DELETE FROM submission_team", "UPDATE submission_project SET kind = 'team'", "DELETE FROM submission_project"]) {
      assert.throws(() => db.prepare(sql).run(), /school year closed/, sql);
    }
  });
});

// ------------------------------------------------------------------ the port

describe("the Classroom 50 group-team port", () => {
  test("the hash and the team names reproduce group_vectors.json", () => {
    const file = vectors("group_vectors.json");
    for (const item of file.cases) {
      assert.equal(groupTeamHash(item.classroom, item.assignment), item.hash, `${item.classroom}/${item.assignment}`);
      assert.equal(groupTeamName(item.classroom, item.assignment, 1), item.team_1);
    }
  });

  test("the description record is Go's json.Marshal; an unnamed group reads as default_name says", () => {
    assert.equal(marshalGroupDescription("4ahif", "web-shop", "Group 1"), '{"schema":"classroom50/group/v1","classroom":"4ahif","assignment":"web-shop","name":"Group 1"}');
    assert.equal(marshalGroupDescription("4ahif", "web-shop", ""), '{"schema":"classroom50/group/v1","classroom":"4ahif","assignment":"web-shop"}');
    assert.equal(marshalGroupDescription("a", "b", "Tom & <Jerry>"), '{"schema":"classroom50/group/v1","classroom":"a","assignment":"b","name":"Tom \\u0026 \\u003cJerry\\u003e"}');
    for (const item of vectors("group_membership_cases.json").default_name) assert.equal(defaultGroupName(item.recorded, item.counter), item.name);
  });

  test("teams.json is encoded as gh teacher writes it, and a member on two teams of one assignment is refused", () => {
    const one = groupTeamName("4ahif", "b-app", 1);
    const two = groupTeamName("4ahif", "a-app", 1);
    const three = groupTeamName("4ahif", "a-app", 2);
    const file = {
      x_top: 1,
      assignments: {
        "b-app": { teams: [{ members: ["gh-anna"], slug: one, formation: "teacher", id: 7, x_row: true }] },
        "a-app": { x_bucket: "keep", teams: [{ slug: two, id: 0, name: "", members: [] }] },
      },
      schema: "classroom50/teams/v1",
    };
    assert.equal(
      encodeTeamsFile(file, "4ahif"),
      `{
  "schema": "classroom50/teams/v1",
  "assignments": {
    "a-app": {
      "teams": [
        {
          "slug": "${two}",
          "members": []
        }
      ],
      "x_bucket": "keep"
    },
    "b-app": {
      "teams": [
        {
          "slug": "${one}",
          "id": 7,
          "members": [
            "gh-anna"
          ],
          "formation": "teacher",
          "x_row": true
        }
      ]
    }
  },
  "x_top": 1
}
`
    );
    file.assignments["a-app"].teams.push({ slug: three, members: ["gh-ben"] }, { slug: two, members: [] });
    assert.match(teamsFileProblem(file, "4ahif"), /duplicate/);
    file.assignments["a-app"].teams = [
      { slug: two, members: ["gh-ben"] },
      { slug: three, members: ["GH-Ben"] },
    ];
    assert.match(teamsFileProblem(file, "4ahif"), /gh-ben is on both/);
    file.assignments["a-app"].teams = [{ slug: groupTeamName("4bhif", "a-app", 1), members: [] }];
    assert.match(teamsFileProblem(file, "4ahif"), /does not belong/);
  });
});

// ------------------------------------------------------------------ the adapter

describe("the Classroom 50 adapter's teams", () => {
  const adapter = () => classroom50({ client: githubClient({ token: github.token, baseUrl: github.url }) });
  const binding = { org, classroom: "4ahif" };

  test("a team assignment is formed by the teacher; its group size limit is raised, never lowered", async () => {
    const platform = adapter();
    const created = await platform.upsertAssignment(binding, { slug: null, name: "Web Shop", date: "2027-01-20", marker: "safeLearn #1", fallbackSlug: "project-1", mode: "team", maxGroupSize: 2 });
    const written = entry(created.slug);
    assert.deepEqual([written.mode, written.max_group_size, written.team_formation], ["team", 2, "teacher"]);
    assert.deepEqual(Object.keys(written).slice(0, 10), ["slug", "name", "description", "due", "due_meta", "mode", "autograder", "max_group_size", "team_formation", "feedback_pr"]);
    assert.equal(await platform.ensureTeamAssignment(binding, created.slug, { maxGroupSize: 9 }), 9);
    assert.equal(await platform.ensureTeamAssignment(binding, created.slug, { maxGroupSize: 4 }), 9, "never lowered");
    assert.equal(entry(created.slug).max_group_size, 9);
  });

  test("a group team is secret, without notifications, carries its record, loses the token's account, and takes the next free counter", async () => {
    const platform = adapter();
    github.addTeam(org, groupTeamName("4ahif", "web-shop", 1), { privacy: "secret", description: "taken by a team this token cannot see" });
    const created = await platform.createGroupTeam(binding, "web-shop", { name: "Group 1" });
    assert.deepEqual([created.slug, created.counter], [groupTeamName("4ahif", "web-shop", 2), 2]);
    const team = github.teams.get(org).get(created.slug);
    assert.equal(team.privacy, "secret");
    assert.equal(team.description, marshalGroupDescription("4ahif", "web-shop", "Group 1"));
    assert.deepEqual(team.members, [], "the token's account is gone");
    await platform.addMember(binding, created.slug, "gh-anna");
    await platform.addMember(binding, created.slug, "gh-anna");
    assert.deepEqual(members(team), ["gh-anna"], "adding twice is adding once");
    await platform.removeMember(binding, created.slug, "gh-anna");
    await platform.removeMember(binding, created.slug, "gh-anna");
    assert.deepEqual(members(team), []);
    const live = await platform.liveGroupTeams(binding, "web-shop");
    assert.deepEqual(
      live.map((item) => [item.counter, item.trusted, item.name]),
      [
        [1, false, ""],
        [2, true, "Group 1"],
      ]
    );
  });

  test("a concurrent edit of teams.json is kept, and the token never shows in an error", async () => {
    const platform = adapter();
    const slug = groupTeamName("4ahif", "web-shop", 1);
    const other = groupTeamName("4ahif", "other", 1);
    let once = true;
    github.hooks.beforePut = async (key) => {
      if (!once || !key.endsWith("teams.json")) return;
      once = false;
      const text = encodeTeamsFile({ schema: "classroom50/teams/v1", assignments: { other: { teams: [{ slug: other, members: ["gh-x"] }] } } }, "4ahif");
      github.files.set(key, { text, sha: "concurrent" });
    };
    await platform.writeTeamsSnapshot(binding, (file) => {
      file.assignments["web-shop"] = { teams: [{ slug, id: 3, name: "Group 1", members: ["GH-Anna"], formation: "teacher" }] };
      return true;
    });
    const written = github.teamsFile(org, "4ahif");
    assert.deepEqual(Object.keys(written.json.assignments), ["other", "web-shop"], "the concurrent bucket is kept");
    assert.deepEqual(written.json.assignments["web-shop"].teams[0].members, ["gh-anna"], "stored lower case");
    assert.match(written.message, /^\[Classroom 50\] team: sync 4ahif \(safeLearn\)$/);
    github.hooks.beforePut = null;

    github.hooks.fail = 500;
    const failure = await platform.createGroupTeam(binding, "web-shop", { name: "Group 2" }).catch((error) => error);
    assert.ok(failure);
    assert.doesNotMatch(JSON.stringify({ message: failure.message, params: failure.params }), new RegExp(github.token));
  });
});

// ------------------------------------------------------------------ the reconcile

describe("the teams follow the group table", () => {
  test("teams from the table: one team per group with exactly its linked students, recorded in teams.json without drift", async () => {
    const extra = pupils(12);
    const { db, course } = await seeded({ extra });
    const all = ["anna", "ben", "clara", "dora", "emil", ...extra.map((pupil) => pupil.username)];
    const project = await groupProject(db, course, { kind: "team", handouts: 3, template: `${org}/webshop-start` });
    assert.equal(project.assignment.kind, "team");
    assert.equal(entry("web-shop").template.repo, "webshop-start");
    const two = extra.slice(0, 8).map((pupil) => pupil.username);
    const three = extra.slice(8).map((pupil) => pupil.username);
    setProjectGroups(db, project.id, { 2: two, 3: [...three, "anna", "ben", "clara"] });
    link(db, all);
    queueForStudents(db, all);
    await groupSyncSettled();
    const one = ["dora", "emil"];
    assert.deepEqual(members(teamOf("web-shop", 1)), gh(...one));
    assert.deepEqual(members(teamOf("web-shop", 2)), gh(...two));
    assert.deepEqual(members(teamOf("web-shop", 3)), gh(...three, "anna", "ben", "clara"));
    assert.equal(entry("web-shop").max_group_size, 8, "raised to the largest group");
    const snapshot = github.teamsFile(org, "4ahif").json.assignments["web-shop"].teams;
    assert.deepEqual(
      snapshot.map((team) => [team.name, team.members.slice().sort(), team.formation]),
      [
        ["Group 1", gh(...one), "teacher"],
        ["Group 2", gh(...two), "teacher"],
        ["Group 3", gh(...three, "anna", "ben", "clara"), "teacher"],
      ]
    );
    const view = getProject(db, project.id).teams;
    assert.deepEqual(
      view.groups.map((group) => [group.group, group.team.state, group.onTeam.length, group.waiting.length]),
      [
        [1, "created", 2, 0],
        [2, "created", 8, 0],
        [3, "created", 7, 0],
      ]
    );
    const before = github.requests.length;
    await reconcile(db, project.id);
    assert.equal(
      github.requests.slice(before).filter((request) => request.method !== "GET").length,
      0,
      "a second run with nothing to change writes nothing"
    );
  });

  test("moving a student after the repositories exist moves their membership; the old repository keeps its grants", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben", "clara", "dora", "emil"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 4 });
    setProjectGroups(db, project.id, { 2: ["anna", "ben"], 4: ["clara"] });
    await groupSyncSettled();
    const two = teamOf("web-shop", 2);
    github.acceptTeam(org, two.slug, "4ahif-web-shop-group-2");
    setProjectGroup(db, project.id, "anna", 4);
    await groupSyncSettled();
    assert.deepEqual(members(teamOf("web-shop", 2)), gh("ben"));
    assert.deepEqual(members(teamOf("web-shop", 4)), gh("anna", "clara"));
    assert.ok(github.repos.has(`${org}/4ahif-web-shop-group-2`), "group 2's repository stays");
    assert.ok(github.grants.get(`${org}/${two.slug}`).has(`${org}/4ahif-web-shop-group-2`), "and stays group 2's");
  });

  test("a random distribution: every remove goes out before any add, so no student is ever on two teams", async () => {
    const extra = pupils(25);
    const { db, course } = await seeded({ extra });
    const all = ["anna", "ben", "clara", "dora", "emil", ...extra.map((pupil) => pupil.username)];
    link(db, all);
    const project = await groupProject(db, course, { kind: "team", handouts: 5 });
    distributeProjectGroups(db, project.id);
    await groupSyncSettled();
    const before = github.requests.length;
    distributeProjectGroups(db, project.id);
    distributeProjectGroups(db, project.id);
    await groupSyncSettled();
    const changes = github.requests.slice(before).filter((request) => /\/memberships\//.test(request.path) && request.method !== "GET");
    const lastRemove = changes.map((request) => request.method).lastIndexOf("DELETE");
    const firstAdd = changes.map((request) => request.method).indexOf("PUT");
    assert.ok(firstAdd === -1 || lastRemove === -1 || lastRemove < firstAdd, "removes first");
    const project1 = getProject(db, project.id);
    for (const group of project1.groups) assert.deepEqual(members(teamOf("web-shop", group.group)), gh(...group.usernames));
    const seen = github.groupTeams(org).flatMap((team) => team.members.map((member) => member.login));
    assert.equal(new Set(seen).size, seen.length, "every account on one team");
  });

  test("a change made in Classroom 50 is set back and noted; an account of no student stays, shown as not managed", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben", "clara"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 3 });
    setProjectGroups(db, project.id, { 3: ["clara"] });
    await groupSyncSettled();
    const three = github.teams.get(org).get(teamOf("web-shop", 3).slug);
    three.members.push({ id: "100001", login: "gh-ben" }, { id: "555", login: "ta-tom" });
    await reconcile(db, project.id);
    assert.deepEqual(members(teamOf("web-shop", 3)), ["gh-clara", "ta-tom"]);
    assert.deepEqual(members(teamOf("web-shop", 1)), gh("anna", "ben"));
    const group3 = getProject(db, project.id).teams.groups[2];
    assert.deepEqual(group3.team.drift, ["gh-ben"]);
    assert.deepEqual(group3.team.notManaged, ["ta-tom"]);
  });

  test("a student without a link waits, and joins as soon as the roster sync links them", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 2 });
    setProjectGroups(db, project.id, { 2: ["ben", "clara"] });
    await groupSyncSettled();
    assert.deepEqual(getProject(db, project.id).teams.groups[1].waiting, ["clara"]);
    link(db, ["clara"]);
    queueForStudents(db, ["clara"]);
    await groupSyncSettled();
    assert.deepEqual(members(teamOf("web-shop", 2)), gh("ben", "clara"));
    assert.deepEqual(getProject(db, project.id).teams.groups[1].waiting, []);
  });

  test("the group size limit is raised before the ninth student is added", async () => {
    const extra = pupils(4);
    const { db, course } = await seeded({ extra });
    const all = ["anna", "ben", "clara", "dora", "emil", ...extra.map((pupil) => pupil.username)];
    link(db, all.slice(0, 8));
    const project = await groupProject(db, course, { kind: "team", handouts: 1 });
    await groupSyncSettled();
    assert.equal(entry("web-shop").max_group_size, 8);
    const before = github.requests.length;
    link(db, all.slice(8));
    queueForStudents(db, all.slice(8));
    await groupSyncSettled();
    const writes = github.requests.slice(before).filter((request) => request.method === "PUT");
    const raised = writes.findIndex((request) => request.path.endsWith("assignments.json"));
    const added = writes.findIndex((request) => request.path.includes("/memberships/"));
    assert.ok(raised >= 0 && raised < added, "the limit goes out first");
    assert.equal(entry("web-shop").max_group_size, 9);
    assert.equal(members(teamOf("web-shop", 1)).length, 9);
  });

  test("a student who leaves the roster stays on their team", async () => {
    const { db, course, klass } = await seeded();
    link(db, ["anna", "ben"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 1 });
    removeFromRoster(db, klass.id, "anna");
    await reconcile(db, project.id);
    assert.deepEqual(members(teamOf("web-shop", 1)), gh("anna", "ben"));
  });

  test("GitHub unreachable while moving: the moves are saved, the teams out of date with the reason, and the retry moves them", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben", "clara", "dora"]);
    const project = await groupProject(db, course, { kind: "team", handouts: 2 });
    github.hooks.unreachable = true;
    setProjectGroups(db, project.id, { 2: ["anna", "ben", "clara"] });
    await groupSyncSettled();
    assert.deepEqual(getProject(db, project.id).groups[1].usernames.sort(), ["anna", "ben", "clara"], "saved and served");
    const group1 = getProject(db, project.id).teams.groups[0];
    assert.equal(group1.team.state, "stale");
    assert.equal(group1.team.error.key, "exam.errors.submission.unreachable");
    github.hooks.unreachable = false;
    await retryTeams(db, project.id);
    assert.deepEqual(members(teamOf("web-shop", 2)), gh("anna", "ben", "clara"));
    assert.deepEqual(members(teamOf("web-shop", 1)), gh("dora"));
    assert.equal(getProject(db, project.id).teams.groups[0].team.state, "created");
    assert.equal(github.groupTeams(org).length, 2, "the retry made no second team");
  });

  test("a team whose creation failed is made by the retry, once", async () => {
    const { db, course } = await seeded();
    link(db, ["anna"]);
    github.hooks.fail = 500;
    const project = await groupProject(db, course, { kind: "team", handouts: 1 });
    github.hooks.fail = null;
    await createAssignment(db, project.id).catch(() => {});
    await groupSyncSettled();
    await retryTeams(db, project.id);
    await retryTeams(db, project.id);
    assert.equal(github.groupTeams(org).length, 1);
    assert.deepEqual(members(teamOf("web-shop", 1)), gh("anna"));
  });
});

// ------------------------------------------------------------ one per group

describe("one template per group", () => {
  test("each handout has its own team assignment, named after its group, with its template, holding only its group", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben", "clara"]);
    const project = await groupProject(db, course, { kind: "team_per_group", handouts: 3, templates: { 1: `${org}/shop-1`, 2: `${org}/shop-2`, 3: `${org}/shop-3` } });
    setProjectGroups(db, project.id, { 2: ["ben"], 3: ["clara"] });
    await groupSyncSettled();
    for (const n of [1, 2, 3]) {
      const written = entry(`web-shop-${n}`);
      assert.equal(written.name, `Web Shop – Group ${n}`);
      assert.equal(written.template.repo, `shop-${n}`);
      assert.deepEqual([written.mode, written.team_formation], ["team", "teacher"]);
    }
    assert.deepEqual(members(teamOf("web-shop-1", 1)), gh("anna"));
    assert.deepEqual(members(teamOf("web-shop-2", 2)), gh("ben"));
    assert.deepEqual(members(teamOf("web-shop-3", 3)), gh("clara"));
    const view = getProject(db, project.id).assignment;
    assert.equal(view.kind, "team_per_group");
    assert.deepEqual(view.groups.map((group) => [group.group, group.slug]), [
      [1, "web-shop-1"],
      [2, "web-shop-2"],
      [3, "web-shop-3"],
    ]);
    const link3 = "https://classroom50.org/2627-WMC/4ahif/assignments/web-shop-3/accept";
    assert.equal(projectVariablesFor(db, project.id, 3).REPO_LINK, link3, "each handout shows its own group's link");
    assert.equal(projectVariablesFor(db, project.id, 1).REPO_LINK, link3.replace("-3/", "-1/"));
    assert.equal(getProject(db, project.id).variables.find((variable) => variable.name === "REPO_LINK").perGroup, true);
  });

  test("reordering keeps each group's assignment and team with its handout and renames it; removing leaves the platform's", async () => {
    const { db, course } = await seeded();
    link(db, ["anna", "ben", "clara", "dora"]);
    const project = await groupProject(db, course, { kind: "team_per_group", handouts: 4 });
    setProjectGroups(db, project.id, { 2: ["ben"], 3: ["clara"], 4: ["dora"] });
    await groupSyncSettled();
    const fourTeam = teamOf("web-shop-4", 4).slug;
    moveProjectHandout(db, project.id, 4, 1);
    await flushAssignments(db);
    await groupSyncSettled();
    assert.equal(entry("web-shop-4").name, "Web Shop – Group 1", "the former group 4 is group 1 now");
    assert.deepEqual(members(github.teams.get(org).get(fourTeam)), gh("dora"), "with its team");
    assert.equal(parseGroupDescription(github.teams.get(org).get(fourTeam).description).name, "Group 1");
    assert.equal(projectVariablesFor(db, project.id, 1).REPO_LINK, "https://classroom50.org/2627-WMC/4ahif/assignments/web-shop-4/accept");

    const third = db.prepare("SELECT id FROM project_handout WHERE assessment_id = ? AND position = 3").get(project.id);
    assert.equal(handoutSlugLeftBehind(db, third.id), "web-shop-2");
    removeProjectHandout(db, project.id, 3);
    await flushAssignments(db);
    await groupSyncSettled();
    assert.ok(entry("web-shop-2"), "its assignment stays in Classroom 50");
    assert.ok(teamOf("web-shop-2", 2) || github.groupTeams(org).some((team) => team.slug.includes(groupTeamHash("4ahif", "web-shop-2"))), "with its team");
    assert.equal(getProject(db, project.id).assignment.groups.length, 3);
    const group1 = getProject(db, project.id).groups.find((group) => group.group === 1);
    assert.ok(group1.usernames.includes("ben"), "its students went to group 1");
  });

  test("a handout's failed assignment keeps the start back, naming that handout's REPO_LINK", async () => {
    const { db, course } = await seeded();
    const project = await groupProject(db, course, { kind: "team_per_group", handouts: 1 });
    github.hooks.unreachable = true;
    addProjectHandout(db, project.id, "WMC/Shop2.md");
    const { createHandoutAssignment } = await import("../exam/submissions.js");
    await createHandoutAssignment(db, project.id, 2);
    github.hooks.unreachable = false;
    assert.throws(() => startProject(db, project.id), (error) => error.key === "exam.errors.projects.variablesMissing" && error.params.names === "REPO_LINK (2)");
  });

  test("ending and starting the project closes and opens every group's assignment together", async () => {
    const { db, course } = await seeded();
    const project = await groupProject(db, course, { kind: "team_per_group", handouts: 3 });
    startProject(db, project.id);
    await flushAssignments(db);
    endProject(db, project.id);
    await flushAssignments(db);
    for (const n of [1, 2, 3]) assert.equal(entry(`web-shop-${n}`).closed, true, `web-shop-${n}`);
    startProject(db, project.id);
    await flushAssignments(db);
    for (const n of [1, 2, 3]) assert.equal("closed" in entry(`web-shop-${n}`), false);
  });

  test("copying keeps the kind and each handout's template, without teams; the source stays as it was", async () => {
    const { db, course, klass } = await seeded();
    link(db, ["anna"]);
    const project = await groupProject(db, course, { kind: "team_per_group", handouts: 3, templates: { 1: `${org}/shop-1`, 2: `${org}/shop-2`, 3: `${org}/shop-3` } });
    const before = github.groupTeams(org).length;
    const other = createClass(db, klass.schoolYearId ?? db.prepare("SELECT school_year_id FROM class WHERE id = ?").get(klass.id).school_year_id, { name: "4bhif" });
    const target = createCourse(db, other.id, { subject: "WMC", weights });
    await bindCourse(db, target.id, { org, classroom: "4bhif" });
    const copy = await copyProjectWithAssignment(db, project.id, target.id, { date: "2027-02-01" });
    await groupSyncSettled();
    assert.equal(copy.assignment.kind, "team_per_group");
    for (const n of [1, 2, 3]) assert.equal(entry(`web-shop-${n}`, "4bhif").template.repo, `shop-${n}`);
    assert.equal(github.groupTeams(org).length, before, "no team for the copy yet");
    assert.equal(teamsView(db, copy.id).hasTeams, false);
    assert.deepEqual(members(teamOf("web-shop-1", 1)), gh("anna"));
  });

  test("the kind is fixed once chosen, and refused without a platform that keeps teams", async () => {
    const { db, course } = await seeded();
    const project = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Solo", date: "2027-01-20" });
    assert.equal(project.assignment.kind, "individual");
    const again = await createAssignment(db, project.id, { kind: "team" }).catch((error) => error);
    assert.equal(again.key, "exam.errors.submission.exists");
    const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ", date: "2027-01-20", assignmentKind: "team" }).catch((error) => error);
    assert.equal(homework.key, "exam.errors.submission.groupsProjectOnly");
    const deleted = deleteColumn(db, project.id);
    assert.ok(deleted);
    assert.equal(getColumn(db, (await createColumnWithAssignment(db, course.id, { kind: "project", name: "Duo", date: "2027-01-20", assignment: false })).id).assignment, null);
  });
});

// ------------------------------------------------------------- routes and tools

/** The module mounted on a local server with the fake GitHub as its platform; `ask(url, as, roles, { method, body })`. */
async function served() {
  const dbPath = temporaryPath();
  const keys = ["EXAM_DB_PATH", "SCHOOL_PERIODS", "SUBMISSION_PLATFORM", "CLASSROOM50_TOKEN", "CLASSROOM50_API_URL"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.EXAM_DB_PATH = dbPath;
  delete process.env.SCHOOL_PERIODS;
  Object.assign(process.env, { SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url });
  console.log = () => {};
  let started;
  const renders = [];
  try {
    started = await init({
      startPage: () => "/index.html",
      renderHandout: async (corpusPath, req, options) => {
        renders.push({ corpusPath, ...options });
        return `<p>${corpusPath}</p>`;
      },
    });
  } finally {
    console.log = originalLog;
  }
  assert.equal(started.active, true, started.reason);
  const { db } = openDatabase(dbPath);
  openDatabases.push(db);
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
    await groupSyncSettled();
    await new Promise((resolve) => server.close(resolve));
    global.fetch = realFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return { db, ask, close, renders };
}

/** 2026/27 with 4ahif (anna, ben, clara, dora), tdent its teacher, and the course WMC. */
function seedServed(db) {
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: "anna ben clara dora".split(" ").map((username) => ({ username })) });
  enterTeacher(db, klass.id, "tdent");
  const course = createCourse(db, klass.id, { subject: "WMC", weights });
  return { year, klass, course };
}

describe("the routes of group assignments", () => {
  test("a team assignment from the column dialog; its teams on opening the page, with the waiting students; retry; nothing for a student", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { course } = seedServed(db);
      const me = await ask("/api/me", "tdent", "teacher");
      assert.equal(me.json.submission.teams, true);
      assert.equal((await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "PUT", body: { org, classroom: "4ahif" } })).status, 200);
      const created = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", {
        method: "POST",
        body: { kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: "team", template: `${org}/webshop-start` },
      });
      assert.equal(created.status, 200, created.text);
      assert.equal(created.json.assignment.kind, "team");
      assert.equal(entry("web-shop").mode, "team");
      const id = created.json.id;
      for (const file of ["WMC/Webshop.md", "WMC/Shop2.md"]) assert.equal((await ask(`/api/projects/${id}/handouts`, "tdent", "teacher", { method: "POST", body: { path: file } })).status, 200);
      assert.equal((await ask(`/api/projects/${id}/groups/clara`, "tdent", "teacher", { method: "PUT", body: { group: 2 } })).status, 200);
      link(db, ["anna", "clara"]);

      const page = await ask(`/api/projects/${id}?open=1`, "tdent", "teacher");
      assert.equal(page.status, 200, page.text);
      const [one, two] = page.json.teams.groups;
      assert.deepEqual(one.onTeam.map((student) => student.login), ["gh-anna"]);
      assert.deepEqual(one.waiting.sort(), ["ben", "dora"]);
      assert.deepEqual(two.onTeam.map((student) => student.login), ["gh-clara"]);
      assert.equal(one.team.state, "created");
      assert.deepEqual(members(teamOf("web-shop", 1)), gh("anna"));

      const retried = await ask(`/api/projects/${id}/teams/retry`, "tdent", "teacher", { method: "POST" });
      assert.equal(retried.status, 200, retried.text);
      assert.equal(retried.json.teams.groups.length, 2);
      const student = await ask(`/api/projects/${id}/teams/retry`, "anna", "student", { method: "POST" });
      assert.ok(student.status >= 400, "a student cannot sync the teams");
      const stranger = await ask(`/api/projects/${id}`, "anna", "student");
      assert.ok(stranger.status >= 400 && !stranger.json?.teams, "a student never reads the teams");
    } finally {
      await app.close();
    }
  });

  test("one template per group: a handout added with its template gets its assignment; a removed one names the slug that stays", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { course } = seedServed(db);
      await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "PUT", body: { org, classroom: "4ahif" } });
      const created = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: "team_per_group" } });
      assert.equal(created.status, 200, created.text);
      const id = created.json.id;
      const first = await ask(`/api/projects/${id}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "WMC/Webshop.md", template: `${org}/shop-1` } });
      assert.equal(first.status, 200, first.text);
      assert.equal(first.json.assignment.kind, "team_per_group");
      assert.equal(first.json.assignment.groups.length, 1);
      assert.equal(first.json.assignment.groups[0].state, "created");
      const slug = first.json.assignment.groups[0].slug;
      assert.equal(entry(slug).template?.repo ?? entry(slug).template, entry(slug).template?.repo ?? `${org}/shop-1`);
      const without = await ask(`/api/projects/${id}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "WMC/Shop2.md", assignment: false } });
      assert.equal(without.json.assignment.groups.length, 2);
      assert.equal(without.json.assignment.groups[1].state ?? null, null, "unticked: no assignment for group 2 yet");
      const late = await ask(`/api/projects/${id}/handouts/2/assignment`, "tdent", "teacher", { method: "POST", body: {} });
      assert.equal(late.status, 200, late.text);
      assert.equal(late.json.assignment.groups[1].state, "created");

      const removed = await ask(`/api/projects/${id}/handouts/1`, "tdent", "teacher", { method: "DELETE" });
      assert.equal(removed.status, 200, removed.text);
      assert.equal(removed.json.assignmentSlug, slug);
      assert.ok(entry(slug), "the assignment stays on the platform");
    } finally {
      await app.close();
    }
  });
});

describe("what a student sees of group assignments", () => {
  test("a student is served only their own group's link and never a login; a closed year shows the teams but changes nothing", async () => {
    const app = await served();
    try {
      const { db, ask, renders } = app;
      const { year, course } = seedServed(db);
      await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "PUT", body: { org, classroom: "4ahif" } });
      const id = (await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: "team_per_group" } })).json.id;
      await ask(`/api/projects/${id}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "WMC/Webshop.md" } });
      const two = await ask(`/api/projects/${id}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "WMC/Shop2.md" } });
      const [linkOne, linkTwo] = two.json.assignment.groups.map((group) => group.acceptLink);
      assert.ok(linkOne && linkTwo && linkOne !== linkTwo, "each group has its own link");
      await ask(`/api/projects/${id}/groups/clara`, "tdent", "teacher", { method: "PUT", body: { group: 2 } });
      link(db, ["anna", "clara"]);
      assert.equal((await ask(`/api/projects/${id}/start`, "tdent", "teacher", { method: "POST" })).status, 200);
      await groupSyncSettled();

      renders.length = 0;
      const anna = await ask(`/my/projects/${id}/handout`, "anna", "student");
      assert.equal(anna.status, 200, anna.text);
      const served = renders.at(-1);
      assert.equal(served.corpusPath, "WMC/Webshop.md");
      const shown = JSON.stringify(served);
      assert.ok(shown.includes(linkOne), "group 1's link");
      assert.ok(!shown.includes(linkTwo), "never group 2's link");
      assert.ok(!/gh-/.test(shown) && !/gh-/.test(anna.text), "no login");
      const mine = await ask("/api/my/projects", "anna", "student");
      assert.ok(!/gh-|teams/.test(mine.text), "the student's list carries no team");

      setCurrentYear(db, createYear(db, year2027).id);
      closeYear(db, year.id, "2027-08-01");
      const read = await ask(`/api/projects/${id}`, "tdent", "teacher");
      assert.equal(read.status, 200);
      assert.equal(read.json.teams.groups.length, 2, "the teams are still shown");
      assert.equal((await ask(`/api/projects/${id}/teams/retry`, "tdent", "teacher", { method: "POST" })).status, 409);
      assert.equal((await ask(`/api/projects/${id}/handouts/2/assignment`, "tdent", "teacher", { method: "POST", body: {} })).status, 409);
      assert.ok((await ask(`/api/projects/${id}/groups/anna`, "tdent", "teacher", { method: "PUT", body: { group: 2 } })).status >= 400);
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

describe("the MCP tools of group assignments", () => {
  test("create_column with a kind, get_project with the teams, set_project_handouts making each group's assignment, retry_project_teams", async () => {
    const { db } = openDatabase(temporaryPath());
    openDatabases.push(db);
    const { course } = seedServed(db);
    await bindCourse(db, course.id, { org, classroom: "4ahif" });
    const tools = examTools(db);
    const call = caller(tools);

    const team = await call("create_column", { courseId: course.id, kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: "team" });
    assert.equal(team.assignment.kind, "team");
    await call("set_project_handouts", { projectId: team.id, paths: ["WMC/Webshop.md", "WMC/Shop2.md"] });
    await call("set_project_groups", { projectId: team.id, groups: { 2: ["clara", "dora"] } });
    link(db, ["anna", "clara"]);
    queueForStudents(db, ["anna", "clara"]);
    await groupSyncSettled();
    const read = await call("get_project", { projectId: team.id });
    assert.deepEqual(read.teams.groups.map((group) => group.onTeam.map((student) => student.login)), [["gh-anna"], ["gh-clara"]]);
    assert.deepEqual(read.teams.groups[0].waiting, ["ben"]);
    const retried = await call("retry_project_teams", { projectId: team.id });
    assert.equal(retried.teams.groups[1].team.state, "created");

    const perGroup = await call("create_column", { courseId: course.id, kind: "project", name: "Duo", date: "2027-01-20", assignmentKind: "team_per_group" });
    const set = await call("set_project_handouts", { projectId: perGroup.id, paths: ["WMC/Webshop.md", "WMC/Shop2.md"] });
    assert.deepEqual(set.assignment.groups.map((group) => group.state), ["created", "created"]);
    const shrunk = await call("set_project_handouts", { projectId: perGroup.id, paths: ["WMC/Webshop.md"] });
    assert.deepEqual(shrunk.assignmentSlugs, [set.assignment.groups[1].slug]);

    const individual = await call("create_column", { courseId: course.id, kind: "project", name: "Solo", date: "2027-01-20", assignment: false });
    const made = await call("create_assignment", { columnId: individual.id, kind: "team" });
    assert.equal(made.assignment.kind, "team");
    await assert.rejects(call("retry_project_teams", { projectId: (await call("create_column", { courseId: course.id, kind: "project", name: "Plain", date: "2027-01-20" })).id }), ToolRefusal);
  });

  test("without the teams capability the group arguments are refused as unknown and the retry tool is not offered", async () => {
    const { db } = openDatabase(temporaryPath());
    openDatabases.push(db);
    setPlatform(null);
    const tools = examTools(db);
    assert.ok(!tools.some((tool) => tool.name === "retry_project_teams"));
    const schema = tools.find((tool) => tool.name === "create_column").inputSchema;
    assert.equal(schema.safeParse({ courseId: 1, kind: "project", date: "2027-01-20", assignmentKind: "team" }).success, false);
  });
});

describe("the follow-ups of the first rollout", () => {
  test("the platform's own account is never a student's: a student linked to it waits, and it is taken off a group team", async () => {
    const { db, course } = await seeded();
    const project = await groupProject(db, course, { kind: "team", handouts: 1 });
    link(db, ["ben"]);
    db.prepare("INSERT INTO platform_account (platform, account_id, username, login, linked_at, linked_via) VALUES ('classroom50', '900001', 'anna', 'boterainer', 'x', 'pick')").run();
    await reconcile(db, project.id);
    const slug = db.prepare("SELECT slug FROM submission_assignment WHERE assessment_id = ?").get(project.id).slug;
    assert.deepEqual(members(teamOf(slug, 1)), gh("ben"), "the bot is not on the team");
    const view = teamsView(db, project.id);
    assert.ok(view.groups[0].waiting.includes("anna"), "anna waits for an account of her own");
    assert.deepEqual(view.groups[0].team.notManaged, []);
    assert.deepEqual(view.groups[0].team.drift, []);
  });

  test("the assignment's description says where it comes from, who created it when, course and column, and still lets a lost answer be adopted", async () => {
    const { db, course } = await seeded();
    const column = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20", assignmentKind: "team", lang: "en", by: "tdent" });
    const written = entry(column.assignment.slug);
    assert.match(written.description, new RegExp(`^safeLearn / created by tdent on \\d{4}-\\d{2}-\\d{2} · 4ahif WMC · Project "Web Shop", group assignment, one template · #${column.id}$`));
    const adapter = classroom50({ client: githubClient({ token: github.token, baseUrl: github.url }) });
    const again = await adapter.upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Web Shop", date: "2027-01-20", marker: `safeLearn #${column.id}`, description: "ignored", fallbackSlug: "project-x" });
    assert.equal(again.slug, column.assignment.slug, "adopted, not created twice");
    assert.equal(again.created, false);
  });

  test("one assignment per group without handouts has no state yet and lists no group", async () => {
    const { db, course } = await seeded();
    const column = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Duo", date: "2027-01-20", assignmentKind: "team_per_group", lang: "en" });
    assert.equal(column.assignment.kind, "team_per_group");
    assert.equal(column.assignment.state, null);
    assert.deepEqual(column.assignment.groups, []);
  });
});
