/**
 * What was added or changed in a planning record since a teacher last opened
 * its page (`planning-change-marks`, planning-page-insights D2, D3).
 *
 * A record is `{ kind, id }`: a `curriculum`, a `forecast` (a lesson plan) or
 * a `course` (its lesson log). `recorded` runs a change of one and stamps the
 * entries whose content it wrote - who, when, on a page or through an MCP
 * tool -, comparing the record before and after, so no writer has to say what
 * it touched. A change that follows in another record, such as a corrected
 * path on the references page, is not run through it and stamps nothing.
 *
 * `openVisit` and `visitOf` answer the marks a teacher's page shows. A visit
 * is read for its own teacher only; no answer names another's.
 */

import { inTransaction, lessonTeacherName } from "./classes.js";

/** An opening less than this after the previous one belongs to the same visit. */
export const VISIT_MS = 30 * 60 * 1000;

const stamps = "added_at, written_at, written_by, written_via";

/** The competences of an item in every line, own ones of an online test included, as one text of `line:competence`; empty before migration 062 (curriculum-competences D8). */
const ticks = `(SELECT GROUP_CONCAT(t.id) FROM
    (SELECT p.line_id || ':' || p.competence_id AS id FROM competence_page p WHERE p.curriculum_id = b.curriculum_id AND p.path = i.path
     UNION SELECT s.line_id || ':' || s.competence_id FROM competence_setup s WHERE s.setup_id = i.setup_id ORDER BY 1) t)`;
const hasTicks = (db) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'competence_setup'").get() !== undefined;

/** Each kind's table and its entries that carry a stamp: `content` is what counts as changed; never a divider, never a task brick. */
const records = {
  curriculum: {
    table: "curriculum_item",
    content: ["path", "text", "ticks"],
    rows: (db) => `SELECT i.id, i.path, i.text, ${hasTicks(db) ? ticks : "NULL"} AS ticks, ${stamps} FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind <> 'divider' ORDER BY i.id`,
  },
  forecast: {
    table: "forecast_entry",
    content: ["path", "text", "role"],
    rows: () => `SELECT e.id, e.path, e.text, e.role, ${stamps} FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id WHERE l.forecast_id = ? ORDER BY e.id`,
  },
  course: {
    table: "plan_entry",
    content: ["path", "text", "reached_to", "continued_from"],
    rows: () => `SELECT id, path, text, reached_to, continued_from, ${stamps} FROM plan_entry WHERE course_id = ? AND task_id IS NULL ORDER BY id`,
  },
};

const rowsOf = (db, { kind, id }) => (id === null || id === undefined ? [] : db.prepare(records[kind].rows(db)).all(id));
const contentOf = (kind, row) => JSON.stringify(records[kind].content.map((column) => row[column] ?? null));

/**
 * Runs `change()`, a write of `record` by `by` (`{ username, via }`, `via`
 * `page` or `mcp`), and stamps what it added or changed, in one transaction:
 *
 * 1. an entry with its id and its content keeps what was kept for it;
 * 2. another takes over what was kept for an entry of the same content that is
 *    gone, each of those once - a record written as a whole has new ids;
 * 3. the rest was written now; an entry that was there before is changed, any
 *    other added.
 *
 * `rewritten`: the change replaces the record or whole lessons, so an id says
 * nothing about what it named before (`plan_entry` uses ids again). A record
 * that is new has `id` null, and `idOf(answer)` names it. Call it inside
 * `withPlanChange` and its like, so that Undo brings the stamps back too.
 * Answers what `change` answers.
 */
export function recorded(db, record, by, change, { rewritten = false, idOf = null } = {}) {
  return inTransaction(db, () => {
    const { kind } = record;
    const before = new Map(rowsOf(db, record).map((row) => [row.id, row]));
    const answer = change();
    const after = rowsOf(db, { kind, id: record.id ?? idOf(answer) });
    const keep = db.prepare(`UPDATE ${records[kind].table} SET added_at = ?, written_at = ?, written_by = ?, written_via = ? WHERE id = ?`);
    const written = db.prepare(`UPDATE ${records[kind].table} SET written_at = ?, written_by = ?, written_via = ? WHERE id = ?`);
    const takeOver = (row, from) => {
      if (["added_at", "written_at", "written_by", "written_via"].every((column) => row[column] === from[column])) return;
      keep.run(from.added_at, from.written_at, from.written_by, from.written_via, row.id);
    };

    const rest = [];
    const same = new Set();
    for (const row of after) {
      const was = before.get(row.id);
      if (was && contentOf(kind, was) === contentOf(kind, row)) {
        same.add(row.id);
        takeOver(row, was);
      } else rest.push(row);
    }
    const there = new Set(after.map((row) => row.id));
    const gone = new Map();
    for (const [id, row] of before) {
      if (same.has(id) || (there.has(id) && !rewritten)) continue;
      const content = contentOf(kind, row);
      gone.set(content, [...(gone.get(content) ?? []), row]);
    }
    const at = new Date().toISOString();
    for (const row of rest) {
      const known = !rewritten && before.has(row.id);
      const from = known ? null : gone.get(contentOf(kind, row))?.shift();
      if (from) takeOver(row, from);
      else if (known) written.run(at, by.username, by.via, row.id);
      else keep.run(at, at, by.username, by.via, row.id);
    }
    return answer;
  });
}

const visitRow = (db, username, { kind, id }) => db.prepare("SELECT since, seen_at FROM planning_visit WHERE username = ? AND record_kind = ? AND record_id = ?").get(username, kind, id) ?? null;

/**
 * The marks of `record` for `username`: `{ since, marks }`, `marks` a list of
 * `{ id, word, by, at, via }` - `word` "new" or "changed", `by` the name of
 * who wrote it from `people` (the held directory), else the username. What
 * they wrote on a page themselves is not marked. Without a visit nothing is.
 */
export function visitOf(db, username, record, { people = null } = {}) {
  const since = visitRow(db, username, record)?.since ?? null;
  if (since === null) return { since, marks: [] };
  const marks = rowsOf(db, record)
    .filter((row) => row.written_at !== null && row.written_at > since && !(row.written_by === username && row.written_via === "page"))
    .map((row) => ({ id: row.id, word: row.added_at !== null && row.added_at > since ? "new" : "changed", by: lessonTeacherName(people, row.written_by), at: row.written_at, via: row.written_via }));
  return { since, marks };
}

const keepVisit = (db, username, { kind, id }, since, seenAt) =>
  db
    .prepare("INSERT INTO planning_visit (username, record_kind, record_id, since, seen_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (username, record_kind, record_id) DO UPDATE SET since = excluded.since, seen_at = excluded.seen_at")
    .run(username, kind, id, since, seenAt);

/**
 * `username` opens the page of `record`: the first time everything there is
 * seen; within `VISIT_MS` of the last opening the visit goes on; later a new
 * one begins, whose marks count from that last opening. Answers `visitOf`.
 */
export function openVisit(db, username, record, options) {
  const at = new Date();
  const visit = visitRow(db, username, record);
  const now = at.toISOString();
  const since = visit === null ? now : at.getTime() - Date.parse(visit.seen_at) >= VISIT_MS ? visit.seen_at : visit.since;
  keepVisit(db, username, record, since, now);
  return visitOf(db, username, record, options);
}

/** "Mark all as seen": nothing is marked for `username` until something is written again. Answers `visitOf`. */
export function markSeen(db, username, record, options) {
  const now = new Date().toISOString();
  keepVisit(db, username, record, now, now);
  return visitOf(db, username, record, options);
}
