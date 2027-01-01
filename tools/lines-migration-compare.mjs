#!/usr/bin/env node
/**
 * Dumps what the migration to lines (068) has to keep, from a copy of an
 * instance's database, as JSON: the labels of every competence for the school
 * and for every class, what every course owes, what every block carries and
 * where it stands on the board of every class, the ticks of every page, and
 * the numbers of the gradebook's ticks.
 *
 *   node tools/lines-migration-compare.mjs dump <exam.sqlite> <out.json>
 *   node tools/lines-migration-compare.mjs compare <before.json> <after.json>
 *
 * Run `dump` with the code before the change on the copy as it is, and with
 * the code of the change on the migrated copy; the database is opened
 * read-only. `compare` names every difference and exits with 1 when there is
 * one. The output holds ids, labels and titles of planning records and no
 * student.
 */

import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

const [mode, first, second] = process.argv.slice(2);

async function dump(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  const { getCourse } = await import("../exam/classes.js");
  const { boardOf } = await import("../exam/class-board.js");
  const competences = await import("../exam/competences.js");
  const who = { admin: true, username: "compare", scope: { all: true } };
  const sorted = (ids) => [...ids].sort((a, b) => a - b);
  const out = { version: db.prepare("PRAGMA user_version").get().user_version, courses: {}, boards: {}, ticks: {}, counts: {} };

  for (const { id } of db.prepare("SELECT id FROM course WHERE curriculum_id IS NOT NULL ORDER BY id").all()) {
    const course = getCourse(db, id);
    const seen = competences.competencesOf(db, course.curriculumId, ...(await layerOf(db, course))).filter((each) => !each.struck);
    out.courses[id] = { owed: sorted(competences.owed(db, course)), labels: Object.fromEntries(seen.map((each) => [each.id, `${each.label} ${each.name}`])) };
  }
  for (const { id, name } of db.prepare("SELECT c.id, c.name FROM class c ORDER BY c.id").all()) {
    let board;
    try {
      board = boardOf(db, { classId: id }, who);
    } catch {
      continue;
    }
    out.boards[`${id} ${name}`] = Object.fromEntries(
      board.subjects.map((subject) => [subject.name, Object.fromEntries(subject.blocks.map((block) => [`${block.id} ${block.title}`, { at: `${block.grade}/${block.semester}`, school: `${block.school.grade}/${block.school.semester}`, moved: block.moved, carries: sorted(block.competences) }]))])
    );
  }
  for (const row of db.prepare("SELECT curriculum_id, path, competence_id FROM competence_page ORDER BY 1, 2, 3").all()) {
    const key = `${row.curriculum_id} ${row.path}`;
    (out.ticks[key] ??= []).push(row.competence_id);
  }
  for (const key of Object.keys(out.ticks)) out.ticks[key] = [...new Set(out.ticks[key])];
  for (const table of ["competence", "assessment_competence", "test_competence", "result_competence"]) out.counts[table] = db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  return out;
}

/** The layer a course's class reads its competences in, as the arguments after the curriculum: the class over the years before lines, its line after. */
async function layerOf(db, course) {
  const lines = await import("../exam/lines.js").catch(() => null);
  if (lines?.effectiveLineId) return [lines.effectiveLineId(db, course.cohort ?? null, course.curriculumId)];
  return [course.cohort ?? null];
}

/** Every path at which `a` and `b` differ, as lines of text. */
function differences(a, b, at = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) || Array.isArray(b)) return [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => differences(a[key] ?? null, b[key] ?? null, `${at}/${key}`));
}

if (mode === "dump" && first && second) {
  fs.writeFileSync(second, JSON.stringify(await dump(first), null, 1));
  console.log(`written ${second}`);
} else if (mode === "compare" && first && second) {
  const [before, after] = [first, second].map((file) => JSON.parse(fs.readFileSync(file, "utf8")));
  const found = differences({ ...before, version: null }, { ...after, version: null });
  console.log(found.length === 0 ? `the same: ${Object.keys(before.courses).length} courses, ${Object.keys(before.boards).length} boards, ${Object.keys(before.ticks).length} ticked pages` : found.join("\n"));
  process.exit(found.length === 0 ? 0 : 1);
} else {
  console.error("usage: lines-migration-compare.mjs dump <exam.sqlite> <out.json> | compare <before.json> <after.json>");
  process.exit(2);
}
