/**
 * The comparison of a takeover (`line-takeover`, "What a class had is
 * compared with what a line expects", line-takeover design 8): for a class, a
 * curriculum of its programme, a line of it and a day, what the class had
 * under the lines it followed before the day against what the line expects.
 *
 * `compareLine` is the one reading of it: before a change, for a candidate
 * line and day; after it, for the class's last change; on the board, whose
 * list of blocks open from the takeover is `blocks.open` of the last change;
 * and over MCP. It is computed when it is asked for, stores nothing and
 * changes nothing.
 *
 * Two lines that are no copies of each other hold different competences and
 * meet only in the legal competences, so the comparison is told per legal
 * competence: both sides are shown, and nothing is merged into one state.
 * Where the two lines belong to two regulations (`regulations`), a legal
 * competence and the one it was copied from are told as the same one.
 * Held and assessed are read as the board of a class reads them
 * (`class-board.js`), over all the class's school years, closed ones
 * included; an earlier stretch's columns are read by that stretch's line.
 *
 * Who may ask is decided by the routes and the MCP tools: the teachers who
 * see the class, and no student.
 */

import { afterSemester, coursesOfCohort, heldItemsOf, heldOf, heldUntil, yearsOfCohort } from "./class-board.js";
import { dayBefore, placesOf, semesterLabel } from "./class-curriculum.js";
import { NotFoundError, viennaToday } from "./classes.js";
import { carriersOf, competencesOf, legalCompetencesOf, legalCompetencesOfLine } from "./competences.js";
import { assessedBetween } from "./gradebook.js";
import { lineRow, stretchesOf } from "./lines.js";
import { counterpartsIn, regulationFor } from "./regulations.js";

/**
 * What the class over the years `cohort` had under each line it followed in
 * curriculum `curriculumId` up to the day `until`, and which of it was
 * assessed by then: a map from a competence's id to `{ id, label, name,
 * legalId, assessed, line }`, each stretch's columns read by that stretch's
 * line. A competence two stretches hold is told by the later one's wording
 * and is assessed once either assessed it; `line` is the name of the line it
 * was held in, null for the class's own planning. `legalId` is of the
 * regulation of that line (`regulations`): who tells it under another one
 * translates it (`counterpartsIn`). The comparison of a takeover and the coverage forecast both read it, so they cannot disagree on
 * what is assessed.
 */
export function assessedOverStretches(db, cohort, curriculumId, until, { courses = coursesOfCohort(db, cohort, curriculumId), stretches = stretchesOf(db, cohort, curriculumId) } = {}) {
  const had = new Map();
  for (const stretch of stretches) {
    const from = stretch.from ?? "";
    if (from > until || stretch.lineId === null) continue;
    const to = stretch.until !== null && stretch.until < until ? stretch.until : until;
    const competences = competencesOf(db, curriculumId, stretch.lineId);
    const assessed = new Set();
    for (const course of courses) for (const id of assessedBetween(db, { ...course, lineId: stretch.lineId }, from, to, competences)) assessed.add(id);
    const line = stretch.own ? null : stretch.name;
    for (const competence of competences) {
      const before = had.get(competence.id);
      had.set(competence.id, { id: competence.id, label: competence.label, name: competence.name, legalId: competence.legalId, assessed: assessed.has(competence.id) || before?.assessed === true, line });
    }
  }
  return had;
}

/**
 * Compares what the class over the years `cohort` had in curriculum
 * `curriculumId` with what a line expects.
 *
 * With `lineId` and `date` it answers what a change to that line from that
 * day on would give; without them it reads the class's last change, its line
 * and its day. For a class with one stretch and no line sent the answer is
 * `{ change: null }`. `heldBy` is the day held is counted by, today without
 * one: the board sends its key date.
 *
 * Answers `{ change, legal, other, blocks, counts }`:
 *
 * - `change`: `{ lineId, name, date, candidate }`, `candidate` for a line and
 *   day sent; `name` null for the class's own planning.
 * - `legal`: per legal competence of the regulation the line belongs to -
 *   without a line, of the class's - `{ id, number, name, had, expects,
 *   covered }`; what was had under one of another regulation counts for its
 *   counterpart there. `had` are the competences the class's lines before
 *   the day held under it, `[{ id, label, name, assessed, line }]`:
 *   `assessed` whether a gradebook column of the class's courses dated before
 *   the day, within the stretch of that line and read by it, assessed it, and
 *   `line` the name of the line it was held in. `expects` are the line's
 *   competences under it, `[{ id, label, name, state }]`: `assessed` when
 *   that same competence was assessed before the day, `ahead` when a block
 *   that covers it in the line stands in a semester that is not over for the
 *   class on the day - or none covers it and the grade it is taught in is not
 *   over -, else `open`. `covered` says whether anything under the legal
 *   competence was assessed before the day.
 * - `other`: `{ had, expects }`, the competences without a legal competence
 *   and those whose legal competence has no counterpart.
 * - `blocks`: `open`, the blocks the line teaches in a semester that is over
 *   on the day and of which the class has not held every page and online
 *   test; `held`, those it teaches in a semester that is not over and that
 *   the class has held wholly; `dropped`, those of which the class held
 *   something and that the line does not use. Each `{ id, title, grade,
 *   semester, label, held: { done, total } }`, the place the line's. Held
 *   is counted without the pages and online tests the class did not do on
 *   purpose (`course-not-done`): `notDone` lists them per block the line
 *   uses, `{ id, title, grade, semester, label, items: [{ path, setupId,
 *   title, year }] }`, `year` the school year of the course that marked
 *   them. They make no block open and are not told as held.
 * - `counts`: `{ open, held, dropped, notDone, legalOpen }`, the numbers of
 *   the three lists, of the pages not done on purpose and of the legal
 *   competences with something open.
 */
export function compareLine(db, cohort, curriculumId, { lineId = null, date = null, heldBy = null, today = viennaToday() } = {}) {
  if (!cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  const stretches = stretchesOf(db, cohort, curriculumId);
  const candidate = lineId !== null && lineId !== undefined;
  if (!candidate && stretches.length < 2) return { change: null };
  const last = stretches.at(-1);
  const day = candidate ? (date ?? today) : last.from;
  const target = candidate ? lineRow(db, lineId) : last.lineId === null ? null : lineRow(db, last.lineId);
  if (target && target.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
  const targetId = target?.id ?? null;

  const years = yearsOfCohort(db, cohort);
  const courses = coursesOfCohort(db, cohort, curriculumId);
  const until = dayBefore(day);

  // What the class had: the competences of each stretch before the day, with whether a column of that stretch assessed them.
  const had = assessedOverStretches(db, cohort, curriculumId, until, { courses, stretches });
  // Told by the regulation of the line compared (`regulations`).
  const regulationId = target ? (target.regulation_id ?? null) : (regulationFor(db, curriculumId, cohort.entry)?.id ?? null);
  const counterpart = counterpartsIn(db, curriculumId, regulationId);
  for (const [id, each] of had) had.set(id, { ...each, legalId: counterpart(each.legalId) });

  // What the line expects.
  const places = placesOf(db, curriculumId, targetId);
  const carriers = targetId === null ? new Map() : carriersOf(db, curriculumId, targetId);
  const over = (place) => afterSemester(years, place, day);
  const expects = (targetId === null ? [] : competencesOf(db, curriculumId, targetId)).map((competence) => {
    const blocks = (carriers.get(competence.id) ?? []).map((blockId) => places.get(blockId)).filter(Boolean);
    const ahead = blocks.length > 0 ? blocks.some((place) => !over(place)) : !over({ grade: competence.taughtGrade, semester: 2 });
    return { id: competence.id, label: competence.label, name: competence.name, legalId: competence.legalId, state: had.get(competence.id)?.assessed ? "assessed" : ahead ? "ahead" : "open" };
  });

  const side = (list, legalId) => list.filter((each) => each.legalId === legalId).map(({ legalId: _, ...told }) => told);
  const legal = (target ? legalCompetencesOfLine(db, targetId) : legalCompetencesOf(db, regulationId)).map((each) => {
    const theirs = side([...had.values()], each.id);
    const wanted = side(expects, each.id);
    return { id: each.id, number: each.number, name: each.name, had: theirs, expects: wanted, covered: theirs.some((competence) => competence.assessed) };
  });
  const other = { had: side([...had.values()], null), expects: side(expects, null) };

  // The blocks: held as the board reads it, over all the class's school years.
  const held = heldUntil(db, courses, heldBy ?? today);
  // The pages and online tests the compared line uses (`block-page-offers`); of a block it does not teach, all of them: whether the class held something of it.
  const items = heldItemsOf(db, curriculumId, targetId);
  const every = heldItemsOf(db, curriculumId, targetId, { every: true });
  const blocks = { open: [], held: [], dropped: [], notDone: [] };
  for (const place of places.values()) {
    // Counted as the board counts (`heldOf`): without what the class did not do on purpose, which makes no block open and is named in a list of its own.
    const { done, total, notDone } = heldOf(db, (place.used ? items : every).get(place.id) ?? [], held);
    const told = { id: place.id, title: place.title, grade: place.grade, semester: place.semester, label: semesterLabel(place), held: { done, total } };
    if (!place.used) {
      if (done > 0) blocks.dropped.push(told);
      continue;
    }
    if (notDone.length > 0) blocks.notDone.push({ id: place.id, title: place.title, grade: place.grade, semester: place.semester, label: semesterLabel(place), items: notDone });
    if (total === 0) continue;
    if (over(place) && done < total) blocks.open.push(told);
    else if (!over(place) && done === total) blocks.held.push(told);
  }
  const legalOpen = legal.filter((each) => each.expects.some((competence) => competence.state === "open")).length;
  return {
    change: { lineId: targetId, name: target?.name ?? null, date: day, candidate },
    legal,
    other,
    blocks,
    counts: { open: blocks.open.length, held: blocks.held.length, dropped: blocks.dropped.length, notDone: blocks.notDone.reduce((sum, block) => sum + block.items.length, 0), legalOpen },
  };
}
