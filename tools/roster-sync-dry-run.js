/**
 * The roster sync's dry run against live classrooms (`classroom50-roster-sync`,
 * design D9): `buildPlan` read-only, for bound courses or for a classroom and
 * a class, printing only counts - no names, logins or e-mails.
 *
 *   node -r dotenv/config tools/roster-sync-dry-run.js [--db <exam.sqlite>] [--course <id> ...]
 *   node -r dotenv/config tools/roster-sync-dry-run.js [--db <exam.sqlite>] --org <org> --classroom <short name> --class <class name>
 *
 * Without `--course` or `--org` it checks every bound course of the current
 * school year. The platform comes from the environment as the server reads
 * it (`SUBMISSION_PLATFORM`, `CLASSROOM50_TOKEN`); the school addresses from
 * the directory's disk cache (`data/directory-cache.json`), as the server
 * holds it.
 *
 * Nothing is written anywhere: the database is copied into a temporary file
 * first (`VACUUM INTO`), a classroom named by `--org` is bound in that copy
 * only, and the plan is built, never applied. GitHub is only read.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { createCourse, currentYear, listClasses, listCourses } from "../exam/classes.js";
import { databasePath, openDatabase } from "../exam/db.js";
import { buildPlan, planGroups } from "../exam/roster-sync.js";
import { configurePlatform } from "../exam/submission-platform/index.js";
import { readDirectoryDiskCache } from "../middlewares/directory-service.js";

function argument(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}
const courseIds = process.argv.flatMap((value, index) => (process.argv[index - 1] === "--course" ? [Number(value)] : []));

const adapter = configurePlatform(process.env, { log: { warn: (line) => console.error(line) } });
if (!adapter?.capabilities?.has("roster")) {
  console.error("No submission platform with the roster capability: set SUBMISSION_PLATFORM and its token.");
  process.exit(1);
}
const cache = readDirectoryDiskCache();
if (!cache) {
  console.error("No directory cache at data/directory-cache.json: start the server once, or copy the cache here.");
  process.exit(1);
}
const people = cache.users
  .filter((user) => typeof user.username === "string" && user.username.trim())
  .map((user) => ({
    username: user.username.trim().toLowerCase(),
    firstName: String(user.firstName ?? "").trim(),
    lastName: String(user.lastName ?? "").trim(),
    email: String(user.email ?? "").trim(),
    roles: {},
  }));

// A copy of the database, so nothing the dry run does can reach the real one.
const source = argument("db") ?? databasePath();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-roster-dry-run-"));
const copy = path.join(dir, "exam.sqlite");
const original = new DatabaseSync(source, { readOnly: true });
original.exec(`VACUUM INTO '${copy.replace(/'/g, "''")}'`);
original.close();
const { db } = openDatabase(copy);

/** The courses to check: named, the one bound in the copy for `--org`, or every bound course of the current year. */
function coursesToCheck() {
  if (courseIds.length > 0) return courseIds;
  const org = argument("org");
  if (org) {
    const className = String(argument("class") ?? "").toLowerCase();
    const classroom = String(argument("classroom") ?? "").toLowerCase();
    const year = currentYear(db);
    const klass = listClasses(db, year.id).find((candidate) => candidate.name === className);
    if (!klass) throw new Error(`No class ${className} in ${year.name}.`);
    const course = listCourses(db, klass.id)[0] ?? createCourse(db, klass.id, { subject: "DRYRUN" });
    db.prepare("INSERT OR REPLACE INTO course_platform (course_id, platform, binding, updated_at) VALUES (?, ?, ?, ?)").run(course.id, adapter.id, JSON.stringify({ org, classroom }), new Date().toISOString());
    return [course.id];
  }
  const year = currentYear(db);
  return db
    .prepare("SELECT p.course_id FROM course_platform p JOIN course k ON k.id = p.course_id JOIN class c ON c.id = k.class_id WHERE c.school_year_id = ? AND p.platform = ? ORDER BY p.course_id")
    .all(year.id, adapter.id)
    .map((row) => row.course_id);
}

/** How many of the class's active students the directory holds an address for, per domain. */
function domains(plan) {
  const byUsername = new Map(people.map((person) => [person.username, person.email]));
  const counts = {};
  for (const username of Object.keys(plan.students)) {
    const email = byUsername.get(username) ?? "";
    const domain = email.includes("@") ? email.split("@").pop().toLowerCase() : "(none)";
    counts[domain] = (counts[domain] ?? 0) + 1;
  }
  return counts;
}

let failed = false;
try {
  for (const courseId of coursesToCheck()) {
    const binding = JSON.parse(db.prepare("SELECT binding FROM course_platform WHERE course_id = ?").get(courseId)?.binding ?? "null");
    const label = binding ? `${binding.org} / ${binding.classroom}` : `course ${courseId}`;
    try {
      const plan = await buildPlan(db, courseId, { people });
      const groups = Object.fromEntries(planGroups.map((group) => [group, plan.lines.filter((line) => line.group === group).length]));
      const via = {
        email: plan.lines.filter((line) => line.group === "link" && line.via === "email").length,
        name: plan.lines.filter((line) => line.group === "link" && line.via === "name").length,
      };
      const reasons = {};
      for (const line of plan.lines.filter((candidate) => candidate.group === "needsYou")) reasons[line.reason] = (reasons[line.reason] ?? 0) + 1;
      console.log(
        JSON.stringify({
          classroom: label,
          course: courseId,
          students: Object.keys(plan.students).length,
          archived: plan.archived,
          groups,
          linkedBy: via,
          needsYou: reasons,
          states: plan.counts,
          schoolEmailDomains: domains(plan),
        })
      );
    } catch (error) {
      failed = true;
      console.log(JSON.stringify({ classroom: label, course: courseId, error: error.key ?? error.message }));
    }
  }
} finally {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
