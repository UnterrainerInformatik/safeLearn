/**
 * Curricula (`curriculum`, curriculum-and-lesson-plan design D1, D6): named
 * records outside any school year, each one subject over all its grades
 * (`curriculum-grades`), with blocks of a grade and of its first or second
 * semester, each block an ordered list of items - a corpus page with an
 * optional note, a line of text, an online test, or a divider. An online test
 * is stored as a `text` that is its title and names its settings
 * (`planned-setup.js`, assessments-from-planning D2).
 *
 * A block stands in the school's standard or is offered (`subject-blocks`):
 * an offered block is one the school does not teach, which a line or a class
 * takes. Its grade and semester are the place it is meant for, and it is
 * ordered among the offered blocks of that semester.
 *
 * A page or an online test stands in its block as part of the standard or as
 * an offer (`block-page-offers`, `curriculum_item.offered`): an offer counts
 * for a course only once the course's line takes it (`itemUseOf` in
 * `class-curriculum.js`). The items of one page in one block are kept alike:
 * what the page is there is written to each of them.
 *
 * Every teacher reads every curriculum and changes what its blocks hold; who
 * may call is decided by the routes and the MCP tools, but for the frame's
 * one rule that sits on the block (`requireBlockChange`): a block of the
 * school's standard is an admin's, an offered block every teacher's. Positions are dense integers, rewritten in
 * one transaction per move. A page item's kind (`material-names`) is read from
 * the page's name at every read and never stored; an item whose path names no
 * page is kept and reads as dead.
 *
 * The blocks are one set for all regulations of a curriculum (`regulations`,
 * `exam/regulations.js`); the legal competences told here are those of one:
 * of the line shown, of the one asked for, else of the one that holds for the
 * classes that start now.
 *
 * `course.curriculum_id` and `plan_entry.item_id` carry no foreign key
 * (migration 045): deleting a curriculum clears the courses of open years,
 * and an item id that names nothing any more is harmless, as ids are never
 * reused.
 */

import path from "node:path";

import { parsePageName } from "../material-names.js";
import { carriersOf, checkedGrade, competencesOf, copyTicks, coverableOf, coversOf, legalCompetencesOf, legalCompetencesOfLine, missingOf, ticksOf } from "./competences.js";
import { currentClassOf, hasItemUse, hasOffered, itemUseOf, placesOf, setLineItemUse, useIn } from "./class-curriculum.js";
import { defaultLineId, effectiveLine, followersOf, getLine, hasLines, layersNamed, linesOf, mayChangeLine, namedOwners } from "./lines.js";
import { floorCountsOfLine } from "./floor.js";
import { hasGrades } from "./course-scope.js";
import { hasRegulations, regulationFor, regulationsInDetail, regulationsOf } from "./regulations.js";
import { giveSubjectColours, subjectFamilies } from "./subject-colours.js";
import { ConflictError, currentYear, ForbiddenError, gradeOfClass, inTransaction, InvalidInputError, NotFoundError, problemAt, scopeSql } from "./classes.js";
import { coursesChoosing, forecastsOfCurriculum, ownCourseChoosing } from "./forecast.js";
import { handoutPath, handoutResolves } from "./handout.js";
import { checkedSettings, checkedTestTitle, changeSetup, copySetup, copyTestSlide, hasPlanned, isPresentation, onlineTestInUse, onlineTestSetup, plannedFields, plannedKindOf, renameOnlineTest, setTestSlide, slideFields, slideReader, sweepSetups } from "./planned-setup.js";

export { courseScope } from "./course-scope.js";

/** How the blocks of a curriculum are ordered: by grade once the schema has grades (migration 066), then by semester and place. */
const blockOrder = (db) => `${hasGrades(db) ? "grade, " : ""}semester, ${hasOffered(db) ? "offered, " : ""}position, id`;

/**
 * What a block's view says of the layer `places` (`placesOf` of the line
 * shown, or of the school): `offered`, `used`, and for a line `left` and
 * `taken`, with `place`, `{ grade, semester }`, where the line teaches a
 * block it places elsewhere than the block says.
 */
function useFields(places, block, ofLine) {
  const place = places.get(block.id);
  if (!place) return { offered: false, used: true };
  const elsewhere = place.grade !== place.school.grade || place.semester !== place.school.semester;
  return { offered: place.offered, used: place.used, ...(ofLine ? { left: place.left, taken: place.taken, ...(elsewhere ? { place: { grade: place.grade, semester: place.semester } } : {}) } : {}) };
}

export const itemKinds = Object.freeze(["page", "text", "divider", "onlinetest"]);

/** Whether the database holds curricula yet (migration 045). */
export function hasCurricula(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'curriculum'").get());
}

/** `{ name, kind }` of a corpus page by its path: its name without position, its kind (`material-names`). */
export function pageNameOf(corpusPath) {
  const parsed = parsePageName(path.posix.basename(String(corpusPath)));
  return { name: parsed.name, kind: parsed.kind };
}

/** The link to a corpus page, as the reader serves it. */
export function pageHref(corpusPath) {
  return `/md/${String(corpusPath).split("/").map(encodeURIComponent).join("/")}`;
}

/** A page as the plan and the curriculum show it: path, name, kind, dead, link. */
export function pageView(corpusPath) {
  const { name, kind } = pageNameOf(corpusPath);
  const dead = !handoutResolves(corpusPath);
  return { path: corpusPath, name, materialKind: kind, dead, href: dead ? null : pageHref(corpusPath) };
}

// ------------------------------------------------------------------ checks

/** A name or title: trimmed, control characters as spaces, 1 to `max` characters; refused with `key` otherwise. */
function checkedLine(value, max, key) {
  if (typeof value !== "string") throw new InvalidInputError(key, { max });
  const text = value.replace(/\p{Cc}+/gu, " ").trim();
  if (text.length === 0 || [...text].length > max) throw new InvalidInputError(key, { max });
  return text;
}

/** An optional note of a page: null when empty, up to 200 characters. */
export function checkedNote(value, key = "exam.errors.curriculum.note") {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidInputError(key);
  const text = value.replace(/\p{Cc}+/gu, " ").trim();
  if ([...text].length > 200) throw new InvalidInputError(key);
  return text || null;
}

/** A line of text: 1 to 200 characters. */
export function checkedText(value, key = "exam.errors.curriculum.text") {
  return checkedLine(value, 200, key);
}

/** A corpus path that names a page right now, as stored; refused otherwise. */
export function checkedPage(value, key = "exam.errors.curriculum.path") {
  let corpusPath;
  try {
    corpusPath = handoutPath(value);
  } catch {
    throw new InvalidInputError(key, { path: String(value ?? "") });
  }
  if (!handoutResolves(corpusPath)) throw new InvalidInputError(key, { path: corpusPath });
  return corpusPath;
}

const checkedName = (name) => checkedLine(name, 80, "exam.errors.curriculum.name");
/** A curriculum's full name (`curriculum`): one line of at most 120 characters, which may be empty. */
function checkedFullName(value) {
  if (value === undefined || value === null) return "";
  const text = typeof value === "string" ? value.trim() : null;
  if (text === null || text.length > 120 || /[\r\n]/.test(text)) throw new InvalidInputError("exam.errors.curriculum.fullName");
  return text;
}
const checkedTitle = (title) => checkedLine(title, 80, "exam.errors.curriculum.blockTitle");

function checkedSemester(semester) {
  if (semester !== 1 && semester !== 2) throw new InvalidInputError("exam.errors.curriculum.semester");
  return semester;
}

/**
 * An item as stored: `{ kind, path, text }`, refused as a whole when anything
 * is wrong. An online test - `title` and optionally `categoryIds` - is a
 * `text` with `online`, its settings to write; a page of graded work takes
 * its settings as `setup` when sent (assessments-from-planning D2), a
 * presentation whether it requires a test as `testRequired` when sent
 * (slide-tests D9).
 */
export function checkedItem(db, item) {
  const kind = item?.kind;
  if (!itemKinds.includes(kind)) throw new InvalidInputError("exam.errors.curriculum.itemKind");
  // Whether it is an offer in its block (`block-page-offers`): a page's and an online test's to say, undefined when not said.
  const said = item.offered === undefined || item.offered === null ? undefined : item.offered;
  if (said !== undefined && (typeof said !== "boolean" || (said && !hasItemUse(db)))) throw new InvalidInputError("exam.errors.pageOffers.offered");
  if (said === true && kind !== "page" && kind !== "onlinetest") throw new InvalidInputError("exam.errors.pageOffers.kind");
  const offer = said === undefined ? {} : { offered: said };
  if (kind === "onlinetest") {
    const { template: _none, lengthDays: _neither, ...settings } = item.setup ?? {};
    return { kind: "text", path: null, text: checkedTestTitle(item.title), online: checkedSettings(db, "onlinetest", { ...settings, ...(item.categoryIds === undefined ? {} : { categoryIds: item.categoryIds }) }), ...offer };
  }
  if (kind === "page") {
    const checked = { kind, path: checkedPage(item.path), text: checkedNote(item.note ?? item.text), ...offer };
    const type = plannedKindOf(checked.path);
    if (item.testRequired !== undefined && item.testRequired !== null) {
      if (typeof item.testRequired !== "boolean") throw new InvalidInputError("exam.errors.slideTests.required");
      // Saying that another page requires none changes nothing and is taken.
      if (item.testRequired && !isPresentation(checked.path)) throw new InvalidInputError("exam.errors.slideTests.notPresentation", { path: checked.path });
      if (isPresentation(checked.path)) checked.testRequired = item.testRequired;
    }
    if (item.setup === undefined || item.setup === null) return checked;
    if (type === null) throw new InvalidInputError("exam.errors.planned.noItem");
    const { template, durationMinutes, lengthDays } = item.setup;
    checkedSettings(db, type, { template, durationMinutes, lengthDays });
    return { ...checked, setup: { template, durationMinutes, lengthDays } };
  }
  if (kind === "text") return { kind, path: null, text: checkedText(item.text) };
  return { kind, path: null, text: null };
}

function isUniqueViolation(error) {
  return /UNIQUE constraint failed/.test(error?.message ?? "");
}

// ------------------------------------------------------------------ reading

function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  return row;
}

function blockRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_block WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return row;
}

function itemRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_item WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noItem");
  return row;
}

/**
 * Stores the checked items as rows of block `blockId` from `position` on:
 * an online test finds its settings by its title or gets new ones, a page's
 * settings are written when sent. Inside the caller's transaction. Answers
 * the ids.
 *
 * An item that says `offered` is written as an offer (`block-page-offers`):
 * with the row, so that nothing reads it as a change of what the page is.
 */
function insertItems(db, curriculumId, blockId, position, items) {
  const offers = hasItemUse(db);
  // An online test's settings first: an offer is refused on a text that names none (migration 071).
  const insert = db.prepare(`INSERT INTO curriculum_item (block_id, position, kind, path, text${offers ? ", setup_id, offered" : ""}) VALUES (?, ?, ?, ?, ?${offers ? ", ?, ?" : ""})`);
  return items.map((item, index) => {
    const setupId = item.online ? onlineTestSetup(db, curriculumId, item.text, item.online) : null;
    const id = Number(insert.run(blockId, position + index, item.kind, item.path, item.text, ...(offers ? [setupId, item.offered ? 1 : 0] : [])).lastInsertRowid);
    if (setupId !== null && !offers) db.prepare("UPDATE curriculum_item SET setup_id = ? WHERE id = ?").run(setupId, id);
    if (item.setup) changeSetup(db, curriculumId, { path: item.path, ...item.setup });
    if (item.testRequired !== undefined) setTestSlide(db, curriculumId, { path: item.path, required: item.testRequired });
    return id;
  });
}

/** Refuses an online test whose title another item of the curriculum has already, or `seen`, the titles of the same call. */
function refuseTitleTwice(title, seen, inUse = () => false) {
  const key = title.toLowerCase();
  if (seen.has(key) || inUse(title)) throw new ConflictError("exam.errors.planned.titleTaken", { title });
  seen.add(key);
}

/**
 * An item as read: a page with its name, kind, note, dead and link; a text;
 * an online test with its title; a divider. Graded work carries `graded`, its
 * type, its `setup` and `readiness` (`plannedFields`). With `ticks`
 * (`ticksOf`, none without competences) a page carries the ids of its
 * `competences`, an online test its own and the `derivedCompetences` of its
 * presentations. A presentation carries what `slides` (`slideReader`) reads
 * of it: `testRequired`, `questions`, `category` and `expectedCategory`
 * (slide-tests D9).
 */
function itemView(db, curriculumId, row, ticks = null, slides = () => null, coverable = null, use = null) {
  // Whether it is an offer in its block and whether the layer shown uses it (`block-page-offers`, `itemUseOf`).
  const useFieldsOf = (item) => {
    const found = use ? useIn(use, row.block_id, item) : null;
    return found ? { offered: found.offered, used: found.used, ...(found.used ? {} : { reason: found.reason }) } : {};
  };
  if (row.kind === "page") {
    // `coverable`: what can be ticked on it, the competences its blocks cover in the line shown.
    const competences = ticks ? { competences: ticks.pages.get(row.path) ?? [], coverable: coverable?.pages.get(row.path) ?? [] } : {};
    return { id: row.id, kind: "page", ...pageView(row.path), note: row.text, ...useFieldsOf({ path: row.path }), ...plannedFields(db, curriculumId, { path: row.path }), ...slideFields(slides(row.path)), ...competences };
  }
  if (row.kind === "text" && row.setup_id) {
    const { own, derived } = ticks?.setups.get(row.setup_id) ?? { own: [], derived: [] };
    const competences = ticks ? { competences: own, derivedCompetences: derived, coverable: coverable?.setups.get(row.setup_id) ?? [] } : {};
    return { id: row.id, kind: "onlinetest", title: row.text, text: row.text, setupId: row.setup_id, ...useFieldsOf({ setupId: row.setup_id }), ...plannedFields(db, curriculumId, { setupId: row.setup_id }), ...competences };
  }
  if (row.kind === "text") return { id: row.id, kind: "text", text: row.text };
  return { id: row.id, kind: "divider" };
}

/** The courses of open years that use curriculum `id`, with class, subject and year; within `scope` when given. */
export function coursesUsing(db, id, scope = null, { currentOnly = false } = {}) {
  const filter = scopeSql(scope, "c.id");
  const year = currentOnly ? currentYear(db) : null;
  if (currentOnly && !year) return [];
  return db
    .prepare(
      `SELECT k.id, k.subject, c.id AS classId, c.name AS className, y.id AS yearId, y.name AS yearName
       FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE k.curriculum_id = ? AND y.closed_at IS NULL${currentOnly ? " AND y.id = ?" : ""}${filter.sql}
       ORDER BY y.starts_on, c.name COLLATE NOCASE, k.subject COLLATE NOCASE`
    )
    .all(id, ...(currentOnly ? [year.id] : []), ...filter.params)
    .map((row) => ({ ...row }));
}

/**
 * The grades curriculum `id` holds something in, in order: those of its
 * blocks, of its legal competences - where the regulation names them and
 * where the school teaches them -, of the competences of its lines and of its
 * lesson plans. With `regulationId` the legal competences and the lines are
 * those of that regulation alone (`regulations`).
 */
export function gradesOf(db, id, regulationId = null) {
  if (!hasGrades(db)) return [];
  const own = (alias = "") => (regulationId === null ? "" : ` AND ${alias}regulation_id = ?2`);
  return db
    .prepare(
      `SELECT grade FROM curriculum_block WHERE curriculum_id = ?1
       UNION SELECT grade FROM legal_competence WHERE curriculum_id = ?1${own()}
       UNION SELECT taught_grade FROM legal_competence WHERE curriculum_id = ?1 AND taught_grade IS NOT NULL${own()}
       UNION SELECT h.grade FROM line_competence h JOIN line k ON k.id = h.line_id WHERE k.curriculum_id = ?1 AND h.grade IS NOT NULL${own("k.")}
       UNION SELECT grade FROM forecast WHERE curriculum_id = ?1
       ORDER BY 1`
    )
    .all(id, ...(regulationId === null ? [] : [regulationId]))
    .map((row) => row.grade);
}

/** The default line of the regulation that holds for the classes that start now, as `{ id, name }`, or null. */
function defaultLineOf(db, curriculumId) {
  const id = defaultLineId(db, curriculumId);
  return id === null ? null : { id, name: getLine(db, id).name };
}

/**
 * The line a page of curriculum `curriculumId` shows (curriculum-lines design
 * 8): `lineId` when it names a line of the curriculum - a teachers' line or a
 * class's copy -, else the line the class over the years `cohort` follows or
 * its own copy, else of one regulation (`regulations`) its default line, else
 * its first line by name; null for a regulation without a line. That
 * regulation is `regulationId` when it names one of the curriculum, else the
 * one that holds for the class, which started in `entry`, and without a class
 * the one of the classes that start now.
 *
 * Answers `{ line, lines, defaultLineId, regulation, regulations }`: `line`
 * (`lineView`) with its owners by name from the directory `people`, and with
 * `may`, whether `who` (`{ admin, username, scope }`) may change it, when
 * given; `regulation`, `{ id, from, until }`, the one the line shown belongs
 * to, `lines` its teachers' lines and `defaultLineId` its default line;
 * `regulations` all of the curriculum's (`regulationsInDetail`). A curriculum
 * with several also says `otherLines`, `[{ id, name, regulationId }]`, the
 * teachers' lines of the others.
 */
export function shownLine(db, curriculumId, { lineId = null, cohort = null, entry = cohort?.entry ?? null, regulationId = null, who = null, people = null } = {}) {
  if (!hasLines(db)) return { line: null, lines: [], defaultLineId: null };
  const named = (line) => ({ ...line, owners: namedOwners(line.owners, people) });
  const list = regulationsOf(db, curriculumId);
  const asked = Number.isInteger(lineId) ? db.prepare("SELECT * FROM line WHERE id = ? AND curriculum_id = ?").get(lineId, curriculumId) : null;
  const chosen = regulationId === null ? null : list.find((each) => each.id === regulationId);
  const followed = asked ?? (chosen ? null : cohort ? effectiveLine(db, cohort, curriculumId) : null);
  const holds = followed ? list.find((each) => each.id === (followed.regulation_id ?? null)) : (chosen ?? regulationFor(db, curriculumId, entry));
  const everyLine = linesOf(db, curriculumId);
  const lines = everyLine.filter((line) => line.regulationId === holds.id);
  const id = followed?.id ?? holds.defaultLineId ?? lines[0]?.id ?? null;
  const line = id === null ? null : getLine(db, id);
  // A class's copy carries no name of its own: it is named after its class, that of the current school year where there is one.
  if (line?.own) line.className = currentClassOf(db, line.cohort)?.name ?? `${line.cohort.letters}`;
  return {
    line: line ? { ...named(line), ...(who ? { may: mayChangeLine(db, who, line) } : {}) } : null,
    lines: lines.map(named),
    defaultLineId: holds.defaultLineId,
    ...(hasRegulations(db) ? { regulation: { id: holds.id, from: holds.from, until: holds.until }, regulations: regulationsInDetail(db, curriculumId) } : {}),
    ...(list.length > 1 ? { otherLines: everyLine.filter((each) => each.regulationId !== holds.id).map(({ id: otherId, name, regulationId: of }) => ({ id: otherId, name, regulationId: of })) } : {}),
  };
}

/** The legal competences a page shows with what `shownLine` answered: those of the line, without one those of the regulation shown. */
const legalShown = (db, { line, regulation }) => (line ? legalCompetencesOfLine(db, line.id) : legalCompetencesOf(db, regulation?.id));

/**
 * The curricula by name, each with the `grades` it holds blocks or legal
 * competences in, the number of its items (dividers not
 * counted) and the courses of the current school year that use it, as far as
 * `scope` sees their classes, the number of its `lines`, its `defaultLine` (`{ id, name }` or null), and the numbers of the `competences` of that line and of its `legalCompetences`:
 * the last three of the regulation that holds for the classes that start now, and `regulations` tells them of each (`regulationsInDetail`). With `insights`, which only the page's route
 * asks for (planning-page-insights D10), also how many `lessonPlans` it has
 * and how many of its items name a page that is `gone`.
 */
export function listCurricula(db, scope = null, { insights = false } = {}) {
  if (!hasCurricula(db)) return [];
  const count = db.prepare("SELECT COUNT(*) AS n FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind <> 'divider'");
  const paths = db.prepare("SELECT i.path FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind = 'page'");
  const grades = db.prepare("SELECT grade FROM curriculum_block WHERE curriculum_id = ?1 UNION SELECT grade FROM legal_competence WHERE curriculum_id = ?1 ORDER BY 1");
  return db
    .prepare("SELECT * FROM curriculum ORDER BY name COLLATE NOCASE")
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      fullName: row.full_name ?? "",
      grades: grades.all(row.id).map((each) => each.grade),
      items: count.get(row.id).n,
      // Competences belong to lines (`curriculum-lines`): those of the default line, none without one.
      lines: linesOf(db, row.id).length,
      defaultLine: defaultLineOf(db, row.id),
      competences: competencesOf(db, row.id, defaultLineId(db, row.id)).length,
      legalCompetences: legalCompetencesOf(db, regulationFor(db, row.id).id).length,
      regulations: regulationsInDetail(db, row.id),
      courses: coursesUsing(db, row.id, scope, { currentOnly: true }),
      ...(insights ? { lessonPlans: forecastsOfCurriculum(db, row.id).length, gone: paths.all(row.id).filter((item) => !handoutResolves(item.path)).length } : {}),
    }));
}

/**
 * The competences of `items` no graded work carries (slide-tests D3): no
 * planned graded work, no online test - its own and those of its
 * presentations - and no test slide. Graded work and a test slide on a page
 * the layer shown does not use (`used: false`, `block-page-offers`) carry
 * nothing there. Answers their ids as a set.
 */
export function openCompetences(competences, items) {
  const assessed = new Set(items.filter((item) => item.used !== false && (item.graded || item.testRequired)).flatMap((item) => [...(item.competences ?? []), ...(item.derivedCompetences ?? [])]));
  return new Set(competences.map((competence) => competence.id).filter((id) => !assessed.has(id)));
}

/**
 * Gives every presentation of `items` that is no test slide its `testHint`:
 * the ids of its competences a test here would assess, since nothing else
 * does (slide-tests D3). A presentation the layer shown does not use carries
 * none: it is not among the presentations still to assess there
 * (`block-page-offers`). Answers `items`.
 */
export function withTestHints(competences, items) {
  const open = openCompetences(competences, items);
  for (const item of items) if (item.testRequired === false && item.used !== false) item.testHint = (item.competences ?? []).filter((id) => open.has(id));
  return items;
}

/** The `testHint` of every presentation of curriculum `id` that carries one in its default line, by its path, as `getCurriculum` gives it; for a lesson plan's entries. */
export function testHintsOf(db, id) {
  return new Map(getCurriculum(db, id).blocks.flatMap((block) => block.items).filter((item) => item.testHint).map((item) => [item.path, item.testHint]));
}

/**
 * One curriculum: its name, the `grades` it holds something in (`gradesOf`)
 * and its blocks in order - by grade, the first semester's, then the
 * second's - each with its `grade` and its items in order. `usedBy` is the number of
 * courses of open years that use it, for the confirmation of deleting it.
 * Competences belong to a line (`curriculum-lines`): `line` is the line shown
 * (`shownLine`: `lineId`, else that of the class over the years `cohort`,
 * else of the regulation `regulationId`, or the one that holds, the default
 * line, else the first), null for a regulation without one, with `lines`,
 * `defaultLineId`, `regulation` and `regulations`. `competences` are that line's in order
 * (`competencesOf`), each with its `label` and `legalId`; each block says
 * what it `covers` there, and while there are any, its pages and online tests
 * carry the ticks of that line. `legalCompetences` are the sentences of the
 * regulation shown they belong to, in order (`legalCompetencesOf`). A presentation says whether it requires a
 * page and an online test says whether it is `offered` in its block and
 * whether the line shown `used`s it, with `reason` (`left`, `notTaken`) when
 * not (`block-page-offers`); without a line `used` is what the school's
 * standard uses. A presentation says whether it requires a
 * test and how many questions its question set holds, and one that requires
 * none carries `testHint` while it has competences; `testSlidesWithoutQuestions`
 * counts the test slides without a question set, each page once (slide-tests).
 * `forecasts` lists its forecasts by name (several-lesson-plans D3), each
 * with its `grade`, the courses of the current year that chose it as far as `scope` sees
 * them, `count` the courses of open years that chose it, and `own`, the only one of `username`'s own courses that chose it, or
 * null.
 *
 * With `grade` it is the curriculum as the page of that grade shows it
 * (`curriculum-grades`): the blocks and the lesson plans of that grade alone,
 * and as `competences` those taught in that grade and every other one a
 * block of that grade covers in the line, each of the latter told by its
 * `taughtGrade`; `legalCompetences` are those of the competences listed and
 * those the regulation names for the grade or the school teaches in it.
 * `grade` then names the grade asked for. The test hints stay the whole
 * curriculum's: a competence assessed in another grade needs no test here.
 */
export function getCurriculum(db, id, scope = null, { username = null, grade = null, lineId = null, cohort = null, entry = undefined, regulationId = null, who = null, people = null } = {}) {
  const row = curriculumRow(db, id);
  const only = grade === null || grade === undefined ? null : checkedGrade(grade);
  const items = db.prepare("SELECT * FROM curriculum_item WHERE block_id = ? ORDER BY position, id");
  const shown = shownLine(db, id, { lineId, cohort, entry, regulationId, who, people });
  const layer = shown.line?.id ?? null;
  const competences = competencesOf(db, id, layer);
  const ticks = competences.length > 0 ? ticksOf(db, id, layer, competences) : null;
  const covers = coversOf(db, layer);
  const coverable = ticks ? coverableOf(db, id, layer) : null;
  const slides = slideReader(db, id);
  const places = placesOf(db, id, layer);
  const use = itemUseOf(db, id, layer);
  const every = db
    .prepare(`SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY ${blockOrder(db)}`)
    .all(id)
    .map((block) => ({ id: block.id, grade: block.grade ?? null, semester: block.semester, position: block.position, title: block.title, ...useFields(places, block, layer !== null), covers: covers.get(block.id) ?? [], items: items.all(block.id).map((item) => itemView(db, id, item, ticks, slides, coverable, use)) }));
  if (ticks) withTestHints(competences, every.flatMap((block) => block.items));
  const blocks = only === null ? every : every.filter((block) => block.grade === only);
  const all = blocks.flatMap((block) => block.items);
  const testSlidesWithoutQuestions = new Set(all.filter((item) => item.testRequired && item.questions === 0).map((item) => item.path)).size;
  const forecasts = forecastsOfCurriculum(db, id)
    .filter((forecast) => only === null || forecast.grade === only)
    .map((forecast) => ({
      ...forecast,
      courses: coursesChoosing(db, forecast.id, scope, { currentOnly: true }),
      // All courses of open years that chose it, for the confirmation of deleting it.
      count: coursesChoosing(db, forecast.id).length,
      own: ownCourseChoosing(db, forecast.id, username),
    }));
  const legalCompetences = legalShown(db, shown);
  const listed = only === null ? { competences, legalCompetences } : competencesOfGrade(only, competences, legalCompetences, blocks);
  return {
    id: row.id,
    name: row.name,
    fullName: row.full_name ?? "",
    // The colour family of the subject of its name (`reader-course-colours`), null without one.
    family: subjectFamilies(db)(row.name),
    grades: gradesOf(db, id, shown.regulation?.id),
    ...(only === null ? {} : { grade: only }),
    ...shown,
    ...listed,
    // On the page of a grade: every competence of the line shown, for what a block can be given to cover.
    ...(only === null ? {} : { lineCompetences: competences.map(({ id: competenceId, label, name, legalId, taughtGrade }) => ({ id: competenceId, label, name, legalId, taughtGrade })) }),
    blocks,
    // The competences of the line shown that no block it uses covers (`subject-blocks`), each with the blocks that would.
    missing: missingOf(db, id, layer),
    testSlidesWithoutQuestions,
    usedBy: coursesUsing(db, id).length,
    // On the page of a grade, the courses that work on it: those of its classes and those without a grade.
    courses: coursesUsing(db, id, scope, { currentOnly: true }).filter((course) => only === null || [only, null].includes(gradeOfClass(course.className))),
    forecasts,
  };
}

/**
 * A curriculum as its first page plans it (`curriculum-grades`, "The
 * curriculum's first page plans the subject over its grades"): `{ id, name,
 * grades, legalCompetences, competences, blocks, told, usedBy, courses }`.
 * `blocks` are told by title alone, `{ id, grade, semester, position, title,
 * offered, used, items }`, `items` the number of what a block holds, dividers
 * not counted; `offered` says that the block stands outside the school's
 * standard, `used` whether the line shown teaches it, and for a line `left`,
 * `taken` and `place` (`useFields`). `missing` are the competences of the
 * line shown that no block it uses covers (`missingOf`).
 * `courses` are those of the current year that use it, as far as `scope`
 * sees them, each with its `grade`. The competences, what each block
 * `covers` and everything told of them are those of one line (`shownLine`),
 * answered as `line` with `lines`, `defaultLineId`, `regulation` and
 * `regulations`; the legal competences are those of the regulation shown and
 * the blocks the school's, whatever line of it.
 *
 * `told` says per grade where the school departs from the regulation, derived
 * here and stored nowhere: `[{ grade, legal, fromOther }]`, a grade for each
 * of `grades`. `legal` holds one entry for each legal competence the
 * regulation names for the grade, `{ id, here, forward, back, none,
 * uncarried, missing, elsewhere }`: the ids of its competences taught in the
 * grade, those brought forward and those moved back as `{ id, grade }` with
 * the grade they are taught in, `none` when it has no competence,
 * `uncarried` the ids of those no block covers in the line at all,
 * `missing` those only blocks cover that the line does not use
 * (`subject-blocks`), `{ id, blocks: [{ id, title, reason }] }` with
 * `reason` `left` or `notTaken`, and
 * `elsewhere` those covered only by blocks the line uses and teaches in
 * another grade than the one they are taught in, `{ id, block: { id, title, grade } }` with the first
 * such block. `fromOther` lists the competences taught in the grade and
 * required in another, `{ id, grade }` with the grade the regulation names.
 *
 * `floor` counts what is below the floor in the line shown
 * (`legal-competence-floor`): `{ withoutCompetence, notCarried }`, the numbers
 * of legal competences without a competence and of those whose competences
 * no block the line uses covers (`floorOfLine`); null without a line.
 */
export function subjectOf(db, id, scope = null, { lineId = null, cohort = null, entry = undefined, regulationId = null, who = null, people = null } = {}) {
  const row = curriculumRow(db, id);
  const shown = shownLine(db, id, { lineId, cohort, entry, regulationId, who, people });
  const layer = shown.line?.id ?? null;
  const competences = competencesOf(db, id, layer);
  const legalCompetences = legalShown(db, shown);
  const grades = gradesOf(db, id, shown.regulation?.id);
  const count = db.prepare("SELECT COUNT(*) AS n FROM curriculum_item WHERE block_id = ? AND kind <> 'divider'");
  const covers = coversOf(db, layer);
  const places = placesOf(db, id, layer);
  const blocks = db
    .prepare(`SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY ${blockOrder(db)}`)
    .all(id)
    .map((block) => ({ id: block.id, grade: block.grade, semester: block.semester, position: block.position, title: block.title, ...useFields(places, block, layer !== null), items: count.get(block.id).n, covers: covers.get(block.id) ?? [] }));
  // What no block the line uses covers, though a block covers it there (`subject-blocks`).
  const missing = missingOf(db, id, layer);
  const missingIds = new Set(missing.map((each) => each.id));
  // The blocks that carry each competence, in the curriculum's order: those that cover it in the line shown and that the line uses.
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const carriers = new Map([...carriersOf(db, id, layer)].map(([competenceId, blockIds]) => [competenceId, blockIds.map((blockId) => byId.get(blockId)).filter(Boolean)]));
  const told = grades.map((grade) => ({
    grade,
    legal: legalCompetences
      .filter((legal) => legal.grade === grade)
      .map((legal) => {
        const own = competences.filter((competence) => competence.legalId === legal.id);
        const moved = (shift) => own.filter((competence) => competence.shift === shift).map((competence) => ({ id: competence.id, grade: competence.taughtGrade }));
        return {
          id: legal.id,
          here: own.filter((competence) => competence.taughtGrade === grade).map((competence) => competence.id),
          forward: moved("forward"),
          back: moved("back"),
          none: own.length === 0,
          uncarried: own.filter((competence) => !carriers.has(competence.id) && !missingIds.has(competence.id)).map((competence) => competence.id),
          missing: missing.filter((each) => each.legalId === legal.id).map(({ id: competenceId, blocks: unused }) => ({ id: competenceId, blocks: unused })),
          elsewhere: own.flatMap((competence) => {
            const blocksOf = (carriers.get(competence.id) ?? []).map((block) => ({ ...block, grade: places.get(block.id)?.grade ?? block.grade }));
            if (blocksOf.length === 0 || blocksOf.some((block) => block.grade === competence.taughtGrade)) return [];
            const [{ id: blockId, title, grade: blockGrade }] = blocksOf;
            return [{ id: competence.id, block: { id: blockId, title, grade: blockGrade } }];
          }),
        };
      }),
    fromOther: competences.filter((competence) => competence.taughtGrade === grade && competence.requiredGrade !== null && competence.requiredGrade !== grade).map((competence) => ({ id: competence.id, grade: competence.requiredGrade })),
  }));
  const courses = coursesUsing(db, id, scope, { currentOnly: true }).map((course) => ({ ...course, grade: gradeOfClass(course.className) }));
  // Its lesson plans by name and grade, each with the courses of the current year that chose it, as the grade's page lists them.
  const forecasts = forecastsOfCurriculum(db, id).map((forecast) => ({ ...forecast, courses: coursesChoosing(db, forecast.id, scope, { currentOnly: true }), count: coursesChoosing(db, forecast.id).length }));
  return { id: row.id, name: row.name, fullName: row.full_name ?? "", family: subjectFamilies(db)(row.name), grades, ...shown, legalCompetences, competences, blocks, missing, told, floor: floorCountsOfLine(db, id, layer), forecasts, usedBy: coursesUsing(db, id).length, courses, programmes: programmesHolding(db, id) };
}

/**
 * The competences the page of `grade` shows (`curriculum-grades`): those
 * taught in the grade, and every other one a block of `blocks`, the grade's
 * own, covers in the line shown. The legal competences with them: those of
 * the competences listed, those the regulation names for the grade and those
 * the school teaches in it, so that a new one can be divided there.
 */
function competencesOfGrade(grade, competences, legalCompetences, blocks) {
  const covered = new Set(blocks.flatMap((block) => block.covers ?? []));
  const listed = competences.filter((competence) => competence.taughtGrade === grade || covered.has(competence.id));
  const legalIds = new Set(listed.map((competence) => competence.legalId));
  return { competences: listed, legalCompetences: legalCompetences.filter((legal) => legalIds.has(legal.id) || legal.grade === grade || legal.taughtGrade === grade) };
}

/**
 * The curriculum a course uses as `{ id, name, forecasts }`, or null - also
 * for one deleted since (a closed year's). `forecasts`: its forecasts by
 * name, `{ id, name, grade }`, the choice a course has (`lesson-forecast`):
 * those of the course's `grade`, all of them for a course without one.
 */
export function curriculumOfCourse(db, curriculumId, grade = null) {
  if (curriculumId === null || curriculumId === undefined || !hasCurricula(db)) return null;
  const row = db.prepare("SELECT id, name FROM curriculum WHERE id = ?").get(curriculumId);
  if (!row) return null;
  return { id: row.id, name: row.name, forecasts: forecastsOfCurriculum(db, row.id).filter((forecast) => grade === null || forecast.grade === null || forecast.grade === grade) };
}

// ------------------------------------------------------------------ writes

/** Renumbers the blocks of a grade's semester densely, in their current order: those of the school's standard and the offered ones each for themselves. */
function renumberBlocks(db, curriculumId, grade, semester) {
  const update = db.prepare("UPDATE curriculum_block SET position = ? WHERE id = ?");
  for (const offered of hasOffered(db) ? [0, 1] : [null]) {
    const rows = db
      .prepare(`SELECT id FROM curriculum_block WHERE curriculum_id = ? AND grade = ? AND semester = ?${offered === null ? "" : " AND offered = ?"} ORDER BY position, id`)
      .all(curriculumId, grade, semester, ...(offered === null ? [] : [offered]));
    rows.forEach((row, index) => update.run(index, row.id));
  }
}

/** The ids of the blocks of a grade's semester that stand where `offered` says - in the school's standard, or among the offered ones -, in order, without `exceptId`. */
function blockIdsIn(db, curriculumId, grade, semester, offered, exceptId = null) {
  const group = hasOffered(db) ? " AND offered = ?" : "";
  return db
    .prepare(`SELECT id FROM curriculum_block WHERE curriculum_id = ? AND grade = ? AND semester = ?${group} AND id IS NOT ? ORDER BY position, id`)
    .all(curriculumId, grade, semester, ...(group ? [offered ? 1 : 0] : []), exceptId)
    .map((row) => row.id);
}

/** Renumbers the items of a block densely, in their current order. */
function renumberItems(db, blockId) {
  const rows = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? ORDER BY position, id").all(blockId);
  const update = db.prepare("UPDATE curriculum_item SET position = ? WHERE id = ?");
  rows.forEach((row, index) => update.run(index, row.id));
}

/** Writes the ids of `ids` at the positions of their order, densely. */
function writeOrder(db, table, ids) {
  const update = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
  ids.forEach((id, index) => update.run(index, id));
}

/** A position for an insertion into a list of `length`: the end without one, refused outside 0..length. */
function checkedPosition(position, length) {
  if (position === undefined || position === null) return length;
  if (!Number.isInteger(position) || position < 0 || position > length) throw new InvalidInputError("exam.errors.curriculum.position");
  return position;
}

/** The study programmes that hold curriculum `id` as a subject of any of their tables of lessons (`study-programmes`), by name: `[{ id, name, code }]`. */
function programmesHolding(db, id) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'programme_subject'").get()) return [];
  const held = hasRegulations(db) ? "SELECT t.programme_id FROM programme_table t JOIN programme_subject s ON s.table_id = t.id" : "SELECT s.programme_id FROM programme_subject s";
  return db.prepare(`SELECT p.id, p.name, p.code FROM programme p WHERE p.id IN (${held} WHERE s.curriculum_id = ?) ORDER BY p.name COLLATE NOCASE`).all(id).map((row) => ({ ...row }));
}

/** Whether the database holds a curriculum's full name yet (migration 067): a migration before it runs on curricula too. */
const hasFullName = (db) => db.prepare("SELECT 1 FROM pragma_table_info('curriculum') WHERE name = 'full_name'").get() !== undefined;

/** Writes a curriculum's names: a new one without `id`, answering its id. */
function writeNames(db, id, name, fullName) {
  const full = hasFullName(db);
  if (id === null) return Number(db.prepare(`INSERT INTO curriculum (name${full ? ", full_name" : ""}) VALUES (?${full ? ", ?" : ""})`).run(name, ...(full ? [fullName] : [])).lastInsertRowid);
  db.prepare(`UPDATE curriculum SET name = ?${full ? ", full_name = ?" : ""} WHERE id = ?`).run(name, ...(full ? [fullName] : []), id);
  return id;
}

export function createCurriculum(db, { name, fullName } = {}) {
  const checked = checkedName(name);
  const full = checkedFullName(fullName);
  try {
    const lastInsertRowid = writeNames(db, null, checked, full);
    giveSubjectColours(db);
    return getCurriculum(db, Number(lastInsertRowid));
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.curriculum.nameTaken", { name: checked });
    throw error;
  }
}

/** Changes a curriculum's name and its full name, each only when sent. Answers the curriculum. */
export function renameCurriculum(db, id, { name, fullName } = {}) {
  const row = curriculumRow(db, id);
  const checked = name === undefined ? row.name : checkedName(name);
  const full = fullName === undefined ? (row.full_name ?? "") : checkedFullName(fullName);
  try {
    writeNames(db, id, checked, full);
    giveSubjectColours(db);
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.curriculum.nameTaken", { name: checked });
    throw error;
  }
  return getCurriculum(db, id);
}

/**
 * Deletes a curriculum with its blocks and items. The courses of open years
 * that used it use none afterwards; their plans stay as they are. Answers the
 * courses that used it, as far as `scope` (the asker's classes) sees them.
 */
export function deleteCurriculum(db, id, scope = null) {
  const row = curriculumRow(db, id);
  // Named only as far as the asker sees their classes; the others lose it all the same.
  const courses = coursesUsing(db, id, scope);
  inTransaction(db, () => {
    db.prepare(
      `UPDATE course SET curriculum_id = NULL WHERE curriculum_id = ? AND class_id IN
         (SELECT c.id FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL)`
    ).run(id);
    db.prepare("DELETE FROM curriculum WHERE id = ?").run(id);
  });
  return { deleted: id, name: row.name, courses };
}

/**
 * Refuses a change of block `block` (a row) by a session that may not make it
 * (`subject-blocks`, design 7): an admin changes every block, a teacher an
 * offered one. `who` is `{ admin }`.
 */
export function requireBlockChange(db, who, block) {
  if (who?.admin || block.offered === 1) return;
  throw new ForbiddenError("exam.errors.subjectBlocks.standard", { title: block.title });
}

/** Block `id` as the gates read it: its row, with `offered`. */
export const blockOf = (db, id) => blockRow(db, id);

/**
 * The lines and the classes planned for themselves that take the offered
 * block `blockId`: `{ lines: [{ id, name }], classes: [{ classId, name }] }`
 * (`layersNamed`). Nobody takes a block of the school's standard.
 */
export function takersOf(db, blockId) {
  const block = blockRow(db, blockId);
  if (block.offered !== 1) return { lines: [], classes: [] };
  return layersNamed(db, db.prepare("SELECT line_id FROM line_block WHERE block_id = ?").all(blockId).map((row) => row.line_id));
}

/**
 * Who stops teaching block `blockId` of the school's standard once it is an
 * offered block (`subject-blocks`, design 3): the lines and the classes
 * planned for themselves that teach it where the school has it - they hold no
 * place of their own for it and do not leave it out. `{ lines: [{ id, name,
 * classes: [{ classId, name }] }], classes: [{ classId, name }] }`, each line
 * with the classes that follow it.
 */
export function stoppersOf(db, blockId) {
  const block = blockRow(db, blockId);
  if (block.offered === 1 || !hasLines(db)) return { lines: [], classes: [] };
  const ids = db
    .prepare(
      `SELECT l.id FROM line l WHERE l.curriculum_id = ?1
         AND NOT EXISTS (SELECT 1 FROM line_block t WHERE t.line_id = l.id AND t.block_id = ?2)
         AND NOT EXISTS (SELECT 1 FROM line_block_left t WHERE t.line_id = l.id AND t.block_id = ?2)`
    )
    .all(block.curriculum_id, blockId)
    .map((row) => row.id);
  const named = layersNamed(db, ids);
  return { lines: named.lines.map((line) => ({ ...line, classes: followersOf(db, line.id).map(({ classId, name }) => ({ classId, name })) })), classes: named.classes };
}

/**
 * Adds a block to a semester of a grade, at `position` (the end without one);
 * a block without a grade is refused. With `offered` it is an offered block
 * (`subject-blocks`): the grade and semester are the place it is meant for,
 * and `position` counts among the offered blocks there. Answers the
 * curriculum.
 */
export function addBlock(db, curriculumId, { grade, semester, title, position, offered = false } = {}) {
  curriculumRow(db, curriculumId);
  if (typeof offered !== "boolean") throw new InvalidInputError("exam.errors.subjectBlocks.offered");
  if (offered && !hasOffered(db)) throw new InvalidInputError("exam.errors.subjectBlocks.offered");
  const values = { grade: checkedGrade(grade), semester: checkedSemester(semester), title: checkedTitle(title) };
  inTransaction(db, () => {
    const ids = blockIdsIn(db, curriculumId, values.grade, values.semester, offered);
    const at = checkedPosition(position, ids.length);
    const { lastInsertRowid } = db.prepare("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, ?, ?, ?, ?)").run(curriculumId, values.grade, values.semester, at, values.title);
    if (offered) db.prepare("UPDATE curriculum_block SET offered = 1 WHERE id = ?").run(Number(lastInsertRowid));
    ids.splice(at, 0, Number(lastInsertRowid));
    writeOrder(db, "curriculum_block", ids);
  });
  return getCurriculum(db, curriculumId);
}

/** Renames a block. Answers the curriculum. */
export function renameBlock(db, blockId, { title } = {}) {
  const block = blockRow(db, blockId);
  db.prepare("UPDATE curriculum_block SET title = ? WHERE id = ?").run(checkedTitle(title), blockId);
  return getCurriculum(db, block.curriculum_id);
}

/**
 * Moves a block to `position` of `semester` of `grade` (each its own without
 * one). In another grade it holds the items, notes and ticks it held, and the
 * lesson plans and lesson logs that name its items still name them. An
 * offered block is moved among the offered blocks: its grade and semester are
 * the place it is meant for, and a line that took it teaches it where the
 * line placed it. Answers the curriculum.
 */
export function moveBlock(db, blockId, { grade, semester, position } = {}) {
  const block = blockRow(db, blockId);
  const target = {
    grade: grade === undefined || grade === null ? block.grade : checkedGrade(grade),
    semester: semester === undefined || semester === null ? block.semester : checkedSemester(semester),
  };
  inTransaction(db, () => {
    const ids = blockIdsIn(db, block.curriculum_id, target.grade, target.semester, block.offered === 1, blockId);
    const at = checkedPosition(position, ids.length);
    db.prepare("UPDATE curriculum_block SET grade = ?, semester = ? WHERE id = ?").run(target.grade, target.semester, blockId);
    ids.splice(at, 0, blockId);
    writeOrder(db, "curriculum_block", ids);
    if (target.grade !== block.grade || target.semester !== block.semester) renumberBlocks(db, block.curriculum_id, block.grade, block.semester);
  });
  return getCurriculum(db, block.curriculum_id);
}

/** The refusal of removing an offered block that is taken, naming the lines and classes: in `params.names` and as the lists `lines` and `classes`. */
function refuseTaken(db, block) {
  const takers = takersOf(db, block.id);
  if (takers.lines.length === 0 && takers.classes.length === 0) return;
  const error = new ConflictError("exam.errors.subjectBlocks.taken", { title: block.title, names: [...takers.lines, ...takers.classes].map((each) => each.name).join(", ") });
  error.lines = takers.lines;
  error.classes = takers.classes;
  throw error;
}

/**
 * Removes a block with its items. An offered block that a line or a class
 * planned for itself takes is refused, with those lines and classes
 * (`subject-blocks`). Answers the curriculum.
 */
export function removeBlock(db, blockId) {
  const block = blockRow(db, blockId);
  refuseTaken(db, block);
  inTransaction(db, () => {
    db.prepare("DELETE FROM curriculum_block WHERE id = ?").run(blockId);
    renumberBlocks(db, block.curriculum_id, block.grade, block.semester);
    sweepSetups(db, block.curriculum_id);
  });
  return getCurriculum(db, block.curriculum_id);
}

/**
 * Makes block `blockId` a block of the school's standard (`offered` false) or
 * an offered block (`offered` true) (`subject-blocks`, "Every teacher changes
 * offered blocks and the admin the standard", design 3). An admin's, which
 * the caller sees to.
 *
 * Into the standard the block stands in the grade and semester it was meant
 * for, after the blocks there; a line that took it goes on teaching it where
 * it placed it, and every other line teaches it from now on. Out of the
 * standard a line that holds a place of its own for the block goes on
 * teaching it there, as a block it takes; every other line and class stops
 * teaching it. Without `confirm` that changes nothing and answers `{ changed:
 * false, offered, stops }` (`stoppersOf`); with it, and into the standard
 * always, `{ changed: true, offered, stops }`. A block that is what is asked
 * for already answers `changed: false` with nobody in `stops`. Nothing of
 * the block's items, of what it covers in a line, of its ticks or of its
 * needs changes.
 */
export function setBlockOffered(db, blockId, offered, { confirm = false } = {}) {
  const block = blockRow(db, blockId);
  if (typeof offered !== "boolean" || !hasOffered(db)) throw new InvalidInputError("exam.errors.subjectBlocks.offered");
  const none = { lines: [], classes: [] };
  if ((block.offered === 1) === offered) return { changed: false, offered, stops: none };
  const stops = offered ? stoppersOf(db, blockId) : none;
  if (offered && confirm !== true) return { changed: false, offered: false, stops };
  inTransaction(db, () => {
    const ids = blockIdsIn(db, block.curriculum_id, block.grade, block.semester, offered);
    // The triggers of migration 069 see to the lines: the places that equal the school's go, and what was left out is dropped.
    db.prepare("UPDATE curriculum_block SET offered = ?, position = ? WHERE id = ?").run(offered ? 1 : 0, ids.length, blockId);
    renumberBlocks(db, block.curriculum_id, block.grade, block.semester);
  });
  return { changed: true, offered, stops };
}

// ------------------------------------------------ offers among the pages

/** The page or online test an item row or a checked item names, `{ path, setupId }`, or null for a text and a divider. */
function pageOf(item) {
  if (item.kind === "page") return { path: item.path, setupId: null };
  const setupId = item.setup_id ?? item.setupId ?? null;
  return item.kind === "text" && setupId !== null ? { path: null, setupId } : null;
}

/** What each page and online test of block `blockId` is there: a map from `p <path>` or `s <setupId>` to whether it is an offer (`itemUseOf`). */
function offeredIn(db, curriculumId, blockId) {
  return new Map((itemUseOf(db, curriculumId).get(blockId) ?? []).map((item) => [item.path !== null ? `p ${item.path}` : `s ${item.setupId}`, item.offered]));
}

/**
 * The lines and the classes planned for themselves that use the page or
 * online test `item` (`{ path }` or `{ setupId }`) of block `blockId`, which
 * is part of the standard there (`block-page-offers`, design 3): those that
 * teach the block and do not leave the page out, and so stop counting it
 * once it is an offer. `{ lines: [{ id, name }], classes: [{ classId, name
 * }] }` (`layersNamed`); lines of stretches that ended are not among them,
 * they go on using what they used.
 */
export function usersOfItem(db, blockId, item) {
  const block = blockRow(db, blockId);
  if (!hasLines(db) || !hasItemUse(db)) return { lines: [], classes: [] };
  const ids = db
    .prepare("SELECT id FROM line WHERE curriculum_id = ? AND closed_at IS NULL ORDER BY id")
    .all(block.curriculum_id)
    .map((row) => row.id)
    .filter((lineId) => placesOf(db, block.curriculum_id, lineId).get(blockId)?.used && useIn(itemUseOf(db, block.curriculum_id, lineId), blockId, item)?.used);
  return layersNamed(db, ids);
}

/**
 * Makes the page or online test of item `itemId` an offer in its block
 * (`offered` true) or part of the standard there (`offered` false)
 * (`block-page-offers`, "Every teacher adds an offer and changes what an item
 * is", design 3). Every teacher's, which the caller sees to.
 *
 * What a page is holds for the page in that block, so every item of it there
 * is written. Into the standard a line that took the offer goes on using it,
 * and every other line uses it from now on; out of the standard a line that
 * left the page out goes on not using it, and every other line stops. The
 * triggers of migration 071 see to the lines' rows, and to the lines of
 * stretches that ended, which go on using what they used. Nothing of the
 * item's place, note, ticks or setup changes.
 *
 * Answers `{ changed, offered, stops }`: `stops` names who used the page
 * until then when it goes out of the standard (`usersOfItem`), nobody
 * otherwise. Refused for a text item and a divider.
 */
export function setItemOffered(db, itemId, offered) {
  const item = itemRow(db, itemId);
  const page = pageOf(item);
  if (typeof offered !== "boolean" || !hasItemUse(db)) throw new InvalidInputError("exam.errors.pageOffers.offered");
  if (page === null) throw new InvalidInputError("exam.errors.pageOffers.kind");
  const block = blockRow(db, item.block_id);
  const none = { lines: [], classes: [] };
  const was = offeredIn(db, block.curriculum_id, block.id).get(page.path !== null ? `p ${page.path}` : `s ${page.setupId}`);
  if (was === offered) return { changed: false, offered, stops: none };
  const stops = offered ? usersOfItem(db, block.id, page) : none;
  inTransaction(db, () => {
    if (page.path !== null) db.prepare("UPDATE curriculum_item SET offered = ? WHERE block_id = ? AND kind = 'page' AND path = ?").run(offered ? 1 : 0, block.id, page.path);
    else db.prepare("UPDATE curriculum_item SET offered = ? WHERE block_id = ? AND path IS NULL AND setup_id = ?").run(offered ? 1 : 0, block.id, page.setupId);
  });
  return { changed: true, offered, stops };
}

/**
 * Adds items to a block at `position` (the end without one), in their order:
 * several pages of the picker at once, a text, an online test or a divider.
 * All or nothing; an online test whose title the curriculum has is refused.
 * Answers the curriculum.
 *
 * With `offered` the pages and online tests among them are added as offers
 * (`block-page-offers`); an item that says `offered` itself says so for
 * itself, and without a word an item is part of the standard. A page the
 * block holds already stays what it is there. With `takeFor`, a line's id,
 * that line takes the offers added, in the same transaction: the caller sees
 * to it that the session may change the line and that no class is cut loose
 * by it (design 6).
 */
export function addItems(db, blockId, { items, position, offered, takeFor = null } = {}, by = null) {
  const block = blockRow(db, blockId);
  if (!Array.isArray(items) || items.length === 0) throw new InvalidInputError("exam.errors.curriculum.itemKind");
  if (offered !== undefined && offered !== null && (typeof offered !== "boolean" || (offered && !hasItemUse(db)))) throw new InvalidInputError("exam.errors.pageOffers.offered");
  const seen = new Set();
  const checked = items.map((item) => checkedItem(db, item));
  for (const item of checked) if (item.online) refuseTitleTwice(item.text, seen, (title) => onlineTestInUse(db, block.curriculum_id, title));
  inTransaction(db, () => {
    const ids = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? ORDER BY position, id").all(blockId).map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    // What each is in the block: as the block holds the page already, else as said, for the item or for the call.
    const there = offeredIn(db, block.curriculum_id, blockId);
    const taken = [];
    const written = checked.map((item) => {
      if (item.kind !== "page" && !item.online) return item;
      const key = item.kind === "page" ? `p ${item.path}` : null;
      const is = (key !== null && there.has(key) ? there.get(key) : (item.offered ?? offered ?? false)) === true;
      if (key !== null && !there.has(key)) there.set(key, is);
      return { ...item, offered: is };
    });
    const added = insertItems(db, block.curriculum_id, blockId, ids.length, written);
    ids.splice(at, 0, ...added);
    writeOrder(db, "curriculum_item", ids);
    if (takeFor !== null && takeFor !== undefined) {
      for (const id of added) {
        const row = itemRow(db, id);
        const page = pageOf(row);
        if (page !== null && row.offered === 1 && !taken.some((each) => each.path === page.path && each.setupId === page.setupId)) taken.push(page);
      }
      if (taken.length > 0) setLineItemUse(db, takeFor, blockId, taken, true, { username: by?.username ?? null });
    }
  });
  return getCurriculum(db, block.curriculum_id);
}

/**
 * Changes the note of a page item, the text of a text item or the title of an
 * online test. `path` gives a page item another page (planning-page-insights
 * D10): this item only, at its place and with its note; lesson plans and
 * lesson logs keep what they name. Answers the curriculum.
 */
export function updateItem(db, itemId, { note, text, title, path: newPath } = {}) {
  const item = itemRow(db, itemId);
  if (newPath !== undefined) {
    if (item.kind !== "page") throw new InvalidInputError("exam.errors.curriculum.itemKind");
    const checked = checkedPage(newPath);
    const curriculumId = blockRow(db, item.block_id).curriculum_id;
    inTransaction(db, () => {
      copySetup(db, curriculumId, item.path, checked);
      copyTicks(db, curriculumId, item.path, checked);
      copyTestSlide(db, curriculumId, item.path, checked);
      // What the lines took and left out of the page in this block holds for the page the item names now, unless the block held that one already (`block-page-offers`).
      if (hasItemUse(db) && !db.prepare("SELECT 1 FROM curriculum_item WHERE block_id = ? AND kind = 'page' AND path = ?").get(item.block_id, checked)) {
        db.prepare("DELETE FROM line_item_use WHERE block_id = ? AND path = ?").run(item.block_id, checked);
        db.prepare("INSERT INTO line_item_use (line_id, block_id, path, setup_id, by, at) SELECT line_id, block_id, ?, NULL, by, at FROM line_item_use WHERE block_id = ? AND path = ?").run(checked, item.block_id, item.path);
      }
      db.prepare("UPDATE curriculum_item SET path = ? WHERE id = ?").run(checked, itemId);
      if (note !== undefined) db.prepare("UPDATE curriculum_item SET text = ? WHERE id = ?").run(checkedNote(note), itemId);
      sweepSetups(db, curriculumId);
    });
    return getCurriculum(db, curriculumId);
  }
  if (item.setup_id) {
    inTransaction(db, () => renameOnlineTest(db, item.setup_id, title ?? text));
    return getCurriculum(db, blockRow(db, item.block_id).curriculum_id);
  }
  if (item.kind === "divider") throw new InvalidInputError("exam.errors.curriculum.itemKind");
  const value = item.kind === "page" ? checkedNote(note ?? text) : checkedText(text ?? note);
  db.prepare("UPDATE curriculum_item SET text = ? WHERE id = ?").run(value, itemId);
  return getCurriculum(db, blockRow(db, item.block_id).curriculum_id);
}

/**
 * Moves an item to `position` of the block `blockId` (its own without one) of
 * the same curriculum. Answers the curriculum.
 *
 * Into another block a page or an online test stays what it is - an offer or
 * part of the standard - and what the lines take and leave out of it goes
 * with it (`block-page-offers`, design 2), unless the old block still holds
 * the page in another item. A block that holds the page already keeps what
 * the page is there and what its lines chose.
 */
export function moveItem(db, itemId, { blockId, position } = {}) {
  const item = itemRow(db, itemId);
  const from = blockRow(db, item.block_id);
  const to = blockId === undefined || blockId === null ? from : blockRow(db, blockId);
  if (to.curriculum_id !== from.curriculum_id) throw new NotFoundError("exam.errors.curriculum.noBlock");
  inTransaction(db, () => {
    const ids = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? AND id <> ? ORDER BY position, id").all(to.id, itemId).map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    const page = to.id !== from.id && hasItemUse(db) ? pageOf(item) : null;
    if (page !== null) {
      const key = page.path !== null ? `p ${page.path}` : `s ${page.setupId}`;
      const there = offeredIn(db, to.curriculum_id, to.id);
      const match = page.path !== null ? ["path = ?", page.path] : ["setup_id = ?", page.setupId];
      if (there.has(key)) {
        // In one statement with the block: no change of what the page is there (migration 071).
        db.prepare("UPDATE curriculum_item SET block_id = ?, offered = ? WHERE id = ?").run(to.id, there.get(key) ? 1 : 0, itemId);
      } else {
        db.prepare("UPDATE curriculum_item SET block_id = ? WHERE id = ?").run(to.id, itemId);
        const stays = db.prepare(`SELECT 1 FROM curriculum_item WHERE block_id = ? AND ${page.path !== null ? "kind = 'page' AND path = ?" : "path IS NULL AND setup_id = ?"}`).get(from.id, match[1]);
        if (!stays) {
          // Rows left from a time the new block held the page give way to those that come with it.
          db.prepare(`DELETE FROM line_item_use WHERE block_id = ? AND ${match[0]}`).run(to.id, match[1]);
          db.prepare(`UPDATE line_item_use SET block_id = ? WHERE block_id = ? AND ${match[0]}`).run(to.id, from.id, match[1]);
        }
      }
    }
    db.prepare("UPDATE curriculum_item SET block_id = ? WHERE id = ?").run(to.id, itemId);
    ids.splice(at, 0, itemId);
    writeOrder(db, "curriculum_item", ids);
    if (to.id !== from.id) renumberItems(db, from.id);
  });
  return getCurriculum(db, from.curriculum_id);
}

/** Removes an item. Answers the curriculum. */
export function removeItem(db, itemId) {
  const item = itemRow(db, itemId);
  inTransaction(db, () => {
    db.prepare("DELETE FROM curriculum_item WHERE id = ?").run(itemId);
    renumberItems(db, item.block_id);
    sweepSetups(db, blockRow(db, item.block_id).curriculum_id);
  });
  return getCurriculum(db, blockRow(db, item.block_id).curriculum_id);
}

/**
 * Changes the settings of one planned item of curriculum `id`
 * (assessments-from-planning D10), as `changeSetup`. Answers the item's
 * `{ graded, setup, readiness }`.
 */
export function setPlanned(db, id, input = {}) {
  curriculumRow(db, id);
  if (!hasPlanned(db)) throw new NotFoundError("exam.errors.planned.noItem");
  inTransaction(db, () => {
    changeSetup(db, id, input);
    if (typeof input.path === "string" && typeof input.newPath === "string") copyTicks(db, id, input.path, input.newPath);
  });
  return plannedFields(db, id, input.setupId ? { setupId: input.setupId } : { path: input.newPath ?? input.path });
}

/**
 * Sets or takes away the mark "test required" of the presentation `path` of
 * curriculum `id` (slide-tests D1). Answers the curriculum.
 */
export function setTestRequired(db, id, { path: corpusPath, required } = {}) {
  curriculumRow(db, id);
  setTestSlide(db, id, { path: corpusPath, required });
  return getCurriculum(db, id);
}

/** The curriculum id a block or an item belongs to, for Undo. */
export function curriculumOfBlock(db, blockId) {
  return blockRow(db, blockId).curriculum_id;
}
export function curriculumOfItem(db, itemId) {
  return blockRow(db, itemRow(db, itemId).block_id).curriculum_id;
}

/**
 * Writes a curriculum as a whole (`set_curriculum`, design D6): without
 * `curriculumId` a new one, with it that one's name, blocks and items
 * replaced by what is sent. All or nothing: every refused part is collected
 * as a problem at its field, and nothing is stored while there is one. A
 * plan entry made from an item that goes keeps its path, and with it its
 * tick. The settings of planned graded work not sent stay, a page's by its
 * path and an online test's by its title (assessments-from-planning D2), and
 * so does the mark "test required" of a presentation that does not say
 * (slide-tests D9). Each block names its `grade`, and one without is refused
 * (`curriculum-grades`). A block sent with the title of one the curriculum
 * holds keeps that one's id, so the courses that took it in still do; its
 * items are written anew like every other. `fullName` is kept when it is not
 * sent. Answers the curriculum.
 *
 * Each block may say `offered` (`subject-blocks`): left out, a block the
 * curriculum holds under that title stays what it is and a new block stands
 * in the school's standard. The blocks of a semester are ordered as sent,
 * those of the school's standard and the offered ones each for themselves.
 * An offered block that is sent no more and that a line or a class takes is
 * refused, with a problem that names them.
 *
 * Each page and online test may say `offered` (`block-page-offers`): left
 * out, a page of a block the curriculum holds already stays what it is
 * there, and a new one is part of the standard. Every teacher's to say. A
 * page sent twice in one block is an offer only when each of its items is
 * one. What a line takes and leaves out of a page its block still holds
 * stays; the choices for a page a block holds no more stay stored and count
 * for nothing.
 *
 * With `frame: false` the write is one of a session that may not change the
 * frame (`curriculum`, class-curriculum design 6, subject-blocks design 7):
 * refused for a new curriculum, and refused when it would change the name,
 * the full name or the blocks of the school's standard - their titles,
 * grades, semesters and order -, or whether a block the curriculum holds is
 * offered, with a problem at each part of the frame it would change. What
 * the blocks hold passes, and so do a new offered block, another title or
 * place of an offered block, and the removal of one nobody takes.
 */
export function setCurriculum(db, { curriculumId = null, name, fullName, blocks, frame = true } = {}) {
  const stored = curriculumId !== null && curriculumId !== undefined ? curriculumRow(db, curriculumId) : null;
  if (!frame && stored === null) throw new ForbiddenError("exam.errors.curriculum.frame");
  const problems = [];
  const checkedFull = (() => {
    try {
      return fullName === undefined ? (stored?.full_name ?? "") : checkedFullName(fullName);
    } catch (error) {
      problems.push(problemAt("fullName", error.key, error.params));
      return "";
    }
  })();
  const attempt = (field, fn) => {
    try {
      return fn();
    } catch (error) {
      if (!(error instanceof InvalidInputError || error instanceof ConflictError)) throw error;
      problems.push(problemAt(field, error.key, error.params));
      return null;
    }
  };
  const seen = new Set();
  const checkedOnce = (item) => {
    const checked = checkedItem(db, item);
    if (checked.online) refuseTitleTwice(checked.text, seen);
    return checked;
  };
  const checkedNameValue = attempt("name", () => checkedName(name));
  if (checkedNameValue !== null) {
    const taken = db.prepare("SELECT id FROM curriculum WHERE name = ? COLLATE NOCASE").get(checkedNameValue);
    if (taken && taken.id !== curriculumId) problems.push(problemAt("name", "exam.errors.curriculum.nameTaken", { name: checkedNameValue }));
  }
  if (!Array.isArray(blocks)) problems.push(problemAt("blocks", "exam.errors.curriculum.blocks"));
  const checkedBlocks = (Array.isArray(blocks) ? blocks : []).map((block, b) => ({
    grade: attempt(`blocks[${b}].grade`, () => checkedGrade(block?.grade)),
    semester: attempt(`blocks[${b}].semester`, () => checkedSemester(block?.semester)),
    title: attempt(`blocks[${b}].title`, () => checkedTitle(block?.title)),
    offered: attempt(`blocks[${b}].offered`, () => {
      if (block?.offered === undefined || block?.offered === null) return undefined;
      if (typeof block.offered !== "boolean" || (block.offered && !hasOffered(db))) throw new InvalidInputError("exam.errors.subjectBlocks.offered");
      return block.offered;
    }),
    items: Array.isArray(block?.items)
      ? block.items.map((item, i) => attempt(`blocks[${b}].items[${i}]`, () => checkedOnce(item)))
      : (problems.push(problemAt(`blocks[${b}].items`, "exam.errors.curriculum.itemKind")), []),
  }));
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.curriculum.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  // The blocks there are, by title: one sent under the same title keeps its id, and what it is - of the standard or offered - unless the write says.
  const offers = hasOffered(db);
  const there = stored ? db.prepare(`SELECT id, title, grade, semester, ${offers ? "offered" : "0 AS offered"} FROM curriculum_block WHERE curriculum_id = ? ORDER BY ${blockOrder(db)}`).all(curriculumId) : [];
  const kept = new Map();
  for (const row of there) {
    const key = row.title.toLowerCase();
    kept.set(key, [...(kept.get(key) ?? []), row]);
  }
  const written = new Set();
  const plan = checkedBlocks.map((block, index) => {
    const known = kept.get(block.title.toLowerCase())?.shift() ?? null;
    if (known) written.add(known.id);
    return { ...block, index, known, offered: block.offered ?? (known ? known.offered === 1 : false) };
  });
  const removed = there.filter((row) => !written.has(row.id));
  // An offered block that goes while a line or a class takes it.
  const taken = removed
    .filter((row) => row.offered === 1)
    .map((row) => ({ row, takers: takersOf(db, row.id) }))
    .filter(({ takers }) => takers.lines.length + takers.classes.length > 0);
  if (taken.length > 0) {
    const parts = taken.map(({ row, takers }) => problemAt("blocks", "exam.errors.subjectBlocks.taken", { title: row.title, names: [...takers.lines, ...takers.classes].map((each) => each.name).join(", ") }));
    const error = new ConflictError(parts[0].key, parts[0].params);
    error.problems = parts;
    throw error;
  }
  if (!frame) {
    // What of the frame the write would change, each part at its field.
    const parts = [];
    if (checkedNameValue !== stored.name) parts.push(problemAt("name", "exam.errors.curriculum.frameName"));
    if (checkedFull !== (stored.full_name ?? "")) parts.push(problemAt("fullName", "exam.errors.curriculum.frameFullName"));
    // Whether a block the curriculum holds is offered is the administration's to say.
    for (const block of plan) if (block.known && (block.known.offered === 1) !== block.offered) parts.push(problemAt(`blocks[${block.index}].offered`, "exam.errors.subjectBlocks.frameOffered", { title: block.title }));
    // The blocks of the school's standard, in the order they are stored in: by grade and semester, and within these as sent.
    const standard = there.filter((row) => row.offered !== 1);
    const sent = plan.filter((block) => !block.offered && !(block.known && block.known.offered === 1)).sort((a, b) => a.grade - b.grade || a.semester - b.semester || a.index - b.index);
    if (sent.length !== standard.length) parts.push(problemAt("blocks", "exam.errors.curriculum.frameBlocks", { sent: sent.length, stored: standard.length }));
    else {
      sent.forEach((block, at) => {
        const known = standard[at];
        if (block.title !== known.title || block.grade !== known.grade || block.semester !== known.semester) parts.push(problemAt(`blocks[${block.index}]`, "exam.errors.curriculum.frameBlock", { title: block.title, stored: known.title, grade: known.grade, semester: known.semester === 1 ? "WS" : "SS" }));
      });
    }
    if (parts.length > 0) {
      const error = new ForbiddenError("exam.errors.curriculum.frame");
      error.problems = parts;
      throw error;
    }
  }
  const id = inTransaction(db, () => {
    const target = writeNames(db, stored ? curriculumId : null, checkedNameValue, checkedFull);
    const positions = new Map();
    const insertBlock = db.prepare("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, ?, ?, ?, ?)");
    const reuseBlock = db.prepare("UPDATE curriculum_block SET grade = ?, semester = ?, position = ?, title = ? WHERE id = ?");
    const setOffered = offers ? db.prepare("UPDATE curriculum_block SET offered = ? WHERE id = ?") : null;
    const pageOffers = hasItemUse(db);
    // An online test is known by its title: its settings, and so its key, are those the curriculum holds under that title.
    const testId = db.prepare("SELECT id FROM planned_setup WHERE curriculum_id = ? AND kind = 'onlinetest' AND title = ?");
    const keyOf = (item) => (item.kind === "page" ? `p ${item.path}` : item.online ? ((id) => (id === undefined ? `s new ${item.text.toLowerCase()}` : `s ${id}`))(hasPlanned(db) ? testId.get(target, item.text)?.id : undefined) : null);
    // The items of a block as they are written: each page and online test an offer or not - as said, else as the block holds it (`was`), else part of the standard -, and a page that stands there twice an offer only when each of its items is one.
    const itemsAs = (items, was) => {
      const said = new Map();
      for (const item of items) {
        const key = keyOf(item);
        if (key === null) continue;
        const own = item.offered ?? was.get(key) ?? false;
        said.set(key, (said.get(key) ?? true) && own);
      }
      return items.map((item) => (keyOf(item) === null ? item : { ...item, offered: said.get(keyOf(item)) }));
    };
    for (const block of plan) {
      const place = `${block.grade} ${block.semester} ${block.offered}`;
      const position = positions.get(place) ?? 0;
      positions.set(place, position + 1);
      if (block.known === null) {
        const blockId = Number(insertBlock.run(target, block.grade, block.semester, position, block.title).lastInsertRowid);
        if (block.offered) setOffered.run(1, blockId);
        insertItems(db, target, blockId, 0, itemsAs(block.items, new Map()));
        continue;
      }
      // Into or out of the standard first: the triggers of migration 069 then read the place the block is meant for.
      if ((block.known.offered === 1) !== block.offered) setOffered.run(block.offered ? 1 : 0, block.known.id);
      reuseBlock.run(block.grade, block.semester, position, block.title, block.known.id);
      // What each page is in the block, before and after: a page that changes is changed in place first, so that the lines' rows are read the other way round once (migration 071).
      const was = pageOffers ? offeredIn(db, target, block.known.id) : new Map();
      const items = itemsAs(block.items, was);
      if (pageOffers) {
        const told = new Set();
        for (const item of items) {
          const key = keyOf(item);
          if (key === null || told.has(key) || !was.has(key) || was.get(key) === item.offered) continue;
          told.add(key);
          if (item.kind === "page") db.prepare("UPDATE curriculum_item SET offered = ? WHERE block_id = ? AND kind = 'page' AND path = ?").run(item.offered ? 1 : 0, block.known.id, item.path);
          else db.prepare("UPDATE curriculum_item SET offered = ? WHERE block_id = ? AND path IS NULL AND setup_id = ?").run(item.offered ? 1 : 0, block.known.id, Number(key.slice(2)));
        }
      }
      db.prepare("DELETE FROM curriculum_item WHERE block_id = ?").run(block.known.id);
      insertItems(db, target, block.known.id, 0, items);
    }
    // What was not sent goes last: a new block never gets the id of one that went.
    for (const row of removed) db.prepare("DELETE FROM curriculum_block WHERE id = ?").run(row.id);
    sweepSetups(db, target);
    return target;
  });
  giveSubjectColours(db);
  return getCurriculum(db, id);
}
