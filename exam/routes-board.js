/**
 * Routes of the study programmes, of the lines and of the board
 * (`study-programmes`, `curriculum-lines`, `class-curriculum`): the
 * programmes for every teacher to read and an admin to write, the lines of a
 * curriculum, the board of a programme for the school's standard, for a line
 * and for a class, and the writes of a line's and a class's planning and of
 * the needs, and the page Coverage of a programme with its data
 * (`legal-competence-floor`) and the coverage forecast of its classes
 * (`coverage-forecast`), which every teacher reads and nothing writes, and
 * the page Regulations (`regulations`): every teacher reads the programme's
 * tables of lessons and its subjects' regulations side by side, and an admin
 * starts, corrects and deletes them.
 *
 * The gates are here and nowhere else (class-curriculum design 6, 7,
 * curriculum-lines design 6): the school's standard, the programmes, the
 * needs and a curriculum's default line are an admin's; a line is changed by
 * an admin and by its owners (`mayChangeLine`); a class's planning of a
 * subject by an admin and by a teacher who sees the class and whom the
 * timetable names in the subject there. A write for a class that still
 * follows a line cuts the class loose, inside the write's transaction
 * (`withLineChange`). Taking an offered block and leaving a block out
 * (`subject-blocks`) are writes of a line's and a class's planning like a
 * place; making a block one of the school's standard is an admin's. A class
 * the session does not see is a path with nothing behind it. Students are
 * refused everything.
 */

import { contextFromQuery, teacherShell } from "./bar.js";
import { boardClass, boardOf, coursesOfCohort, layerRights, refusePastSemester, withSchoolMove } from "./class-board.js";
import { placesOf, semesterLabel, setBlockNeeds, setLineBlock, setLineBlockUse, setLineItemUse, withBlockNeedsChange } from "./class-curriculum.js";
import { asRefusal, ForbiddenError, InvalidInputError, NotFoundError, viennaToday, visibleRecord } from "./classes.js";
import { addCompetence, carriersOf, competencesOf, coversOf, curriculumOfCompetence, missingOf, removeCompetence, setBlockCompetences, setCover, updateCompetence } from "./competences.js";
import { forecastOfClass, forecastOfProgramme } from "./coverage-forecast.js";
import { blockOf, curriculumOfBlock, moveBlock, setBlockOffered } from "./curriculum.js";
import { floorOfProgramme } from "./floor.js";
import { actsAsAdmin, classScope, identityOf, requireAdmin, requireTeacher, teacherPage } from "./gate.js";
import {
  changeLineFrom,
  checkChangeDay,
  createLine,
  defaultLineId,
  deleteLine,
  effectiveLineId,
  followersOf,
  followLine,
  getLine,
  lineRow,
  linesOf,
  mayChangeLine,
  moveLineChange,
  namedOwners,
  requireLineChange,
  setDefaultLine,
  takeBackLineChange,
  unlinkedByCopy,
  updateLine,
  withLineChange,
  withStretchChange,
} from "./lines.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme, withProgrammeChange } from "./programmes.js";
import { heldDirectory } from "./routes-classes.js";
import { compareLine } from "./takeover.js";
import { deleteRegulation, planStart, regulationsOfProgramme, setStartingYear, startRegulations } from "./regulations.js";
import { createUndoStore, offerUndo } from "./undo.js";

/** A record id; anything but a positive integer names nothing. */
function idOf(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** The starting year a board is asked for, `?from=2028` (`regulations`): a year of its query, or null for that of the classes that start now. */
const yearOf = (req) => (/^\d{4}$/.test(String(req.query?.from ?? "")) ? Number(req.query.from) : null);

/** The key date of a request: an ISO date of its query, or null for today. */
const dateOf = (req) => (typeof req.query?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) && !Number.isNaN(Date.parse(req.query.date)) ? req.query.date : null);

export function registerBoardRoutes(router, { db, handle, startPage, periods = [], undo = createUndoStore(), clock, directory = heldDirectory }) {
  const api = (method, path, fn, gate = requireTeacher) =>
    router[method](
      `/api${path}`,
      gate,
      handle(async (req, res) => {
        res.json(await fn(req, res));
      })
    );
  const adminApi = (method, path, fn) => api(method, path, fn, requireAdmin);
  const write = (fn) => {
    try {
      return fn();
    } catch (error) {
      throw asRefusal(error);
    }
  };
  const whoOf = async (req) => ({ admin: await actsAsAdmin(req), username: identityOf(req), scope: await classScope(db, req) });
  const onPage = (req) => ({ username: identityOf(req), via: "page" });
  const people = () => directory().people;
  /** What the coverage forecast is told by: the school's periods and now. */
  const forecastAt = () => ({ periods, ...(clock ? { at: clock() } : {}) });
  const todayOf = () => viennaToday(clock ? clock() : undefined);

  // ---------------------------------------------------------------- programmes

  api("get", "/programmes", async (req) => ({ programmes: listProgrammes(db), admin: await actsAsAdmin(req) }));
  api("get", "/programmes/:id", async (req) => getProgramme(db, idOf(req.params.id), await classScope(db, req)));
  adminApi("post", "/programmes", (req) => getProgramme(db, write(() => setProgramme(db, { ...(req.body ?? {}), programmeId: null }, onPage(req)))));
  adminApi("put", "/programmes/:id", (req, res) => {
    const id = idOf(req.params.id);
    const change = () => setProgramme(db, { ...(req.body ?? {}), programmeId: id }, onPage(req));
    offerUndo(undo, req, res, write(() => withProgrammeChange(db, id, change)), { kind: "programme", id, admin: true });
    return getProgramme(db, id);
  });
  adminApi("delete", "/programmes/:id", (req, res) => {
    const id = idOf(req.params.id);
    return offerUndo(undo, req, res, withProgrammeChange(db, id, () => deleteProgramme(db, id)), { kind: "programme", id, admin: true });
  });

  // ------------------------------------------------------------- regulations

  // The programme's tables of lessons and its subjects' regulations side by side; every teacher reads them, `admin` says whether the session changes them.
  api("get", "/programmes/:id/regulations", async (req) => ({
    ...regulationsOfProgramme(db, idOf(req.params.id)),
    programmes: listProgrammes(db).map(({ id, name, code }) => ({ id, name, code })),
    admin: await actsAsAdmin(req),
  }));
  // Starts a regulation, `{ year, programmeId, table, curriculumIds, confirm }`: without `confirm` what it would do, and nothing is stored. Not undone by
  // Undo: what was started by mistake is deleted again on the page.
  adminApi("post", "/regulations", (req) => {
    const { confirm, ...input } = req.body ?? {};
    return write(() => (confirm === true ? { started: true, ...startRegulations(db, input, onPage(req)) } : { started: false, ...planStart(db, input) }));
  });
  // A starting year, `{ year, confirm }`, and the deletion, `{ confirm }`, of a regulation or of a table of lessons; without `confirm` who it changes something for.
  for (const [path, key] of [
    ["/regulations/:id", "regulationId"],
    ["/programme-tables/:id", "tableId"],
  ]) {
    adminApi("patch", path, (req) => write(() => setStartingYear(db, { [key]: idOf(req.params.id) }, req.body?.year, { confirm: req.body?.confirm === true }, onPage(req))));
    adminApi("delete", path, (req) => write(() => deleteRegulation(db, { [key]: idOf(req.params.id) }, { confirm: req.body?.confirm === true || req.query?.confirm === "true" })));
  }

  // What is below the floor over the programme's subjects (`legal-competence-floor`) and what its classes cover this year (`coverage-forecast`): every teacher reads it, nothing writes.
  api("get", "/programmes/:id/coverage", async (req) => {
    const id = idOf(req.params.id);
    const who = await whoOf(req);
    return {
      ...floorOfProgramme(db, id, who, { people: people() }),
      forecast: forecastOfProgramme(db, id, who, forecastAt()),
      programmes: listProgrammes(db).map(({ id, name, code }) => ({ id, name, code })),
    };
  });
  // One class's forecast, of `?curriculumId=` alone when sent: the subject's sheet on its board and its lesson logs read it.
  api("get", "/classes/:id/coverage-forecast", async (req) => {
    const classId = visibleRecord(db, await classScope(db, req), "class", idOf(req.params.id));
    return forecastOfClass(db, classId, { ...forecastAt(), curriculumId: req.query?.curriculumId === undefined ? null : idOf(req.query.curriculumId) });
  });

  // ------------------------------------------------------------------ lines

  /** A line as the pages list it: with its owners by name, whether the session may change it, and the classes that follow it as far as the session sees them. */
  const lineAnswer = async (req, line) => {
    const who = await whoOf(req);
    const followers = line.name === null ? [] : followersOf(db, line.id).filter((each) => each.classId !== null && (who.scope.all || who.scope.classIds.has(each.classId)));
    return { ...line, owners: namedOwners(line.owners, people()), may: mayChangeLine(db, who, line), classes: followers.map(({ classId, name }) => ({ classId, name })) };
  };
  /** A teachers' line a write changes, refused unless the session may change it: the refusal names the owners. */
  const ownedLine = async (req, id) => {
    const row = lineRow(db, id);
    if (row.name === null) throw new NotFoundError("exam.errors.lines.none");
    requireLineChange(db, await whoOf(req), row, people());
    return row;
  };

  api("get", "/curricula/:id/lines", async (req) => {
    const curriculumId = idOf(req.params.id);
    return { lines: await Promise.all(linesOf(db, curriculumId).map((line) => lineAnswer(req, line))), defaultLineId: defaultLineId(db, curriculumId) };
  });
  // One line with what it holds: its competences, each with the blocks that cover it, and where it departs from the school.
  api("get", "/lines/:id", async (req) => {
    const line = getLine(db, idOf(req.params.id));
    // A class's copy is read through its class.
    if (line.name === null) throw new NotFoundError("exam.errors.lines.none");
    const carriers = carriersOf(db, line.curriculumId, line.id);
    const places = db.prepare("SELECT t.block_id AS blockId, b.title, t.grade, t.semester FROM line_block t JOIN curriculum_block b ON b.id = t.block_id WHERE t.line_id = ? ORDER BY t.grade, t.semester, b.position").all(line.id);
    return {
      ...(await lineAnswer(req, line)),
      competences: competencesOf(db, line.curriculumId, line.id).map((competence) => ({ ...competence, blocks: carriers.get(competence.id) ?? [] })),
      covers: Object.fromEntries(coversOf(db, line.id)),
      places: places.map((place) => ({ ...place })),
    };
  });
  // `{ name }` creates an empty line, `{ name, copyOf }` a copy of that line; whoever creates it owns it. `regulationId` is the regulation it belongs to
  // (`regulations`); a copy into another one than the line's names the competences left without a legal competence, `unlinked`.
  api("post", "/curricula/:id/lines", async (req) => {
    const id = write(() => createLine(db, idOf(req.params.id), { name: req.body?.name, copyOf: req.body?.copyOf ?? null, regulationId: req.body?.regulationId ?? null }, onPage(req)));
    return { ...(await lineAnswer(req, getLine(db, id))), unlinked: unlinkedByCopy(db, id) };
  });
  api("patch", "/lines/:id", async (req) => {
    const row = await ownedLine(req, idOf(req.params.id));
    const admin = await actsAsAdmin(req);
    return lineAnswer(req, write(() => updateLine(db, row.id, { name: req.body?.name, owners: req.body?.owners }, { admin })));
  });
  // Confirmed on the page; cannot be undone. Refused while a class follows it or it is the default line.
  api("delete", "/lines/:id", async (req) => {
    const row = await ownedLine(req, idOf(req.params.id));
    return write(() => deleteLine(db, row.id));
  });
  adminApi("put", "/curricula/:id/default-line", (req) => write(() => setDefaultLine(db, idOf(req.params.id), req.body?.lineId ?? null, { regulationId: req.body?.regulationId ?? null })));

  // ----------------------------------------------------------------- the board

  /** The board a write answers: the one the page shows, with its key date, and for the school's standard and a line its starting year. */
  const board = async (req, shown) => boardOf(db, { ...shown, date: dateOf(req), from: yearOf(req) }, await whoOf(req), { clock, people: people() });
  /** The class of a class's board, as far as the session sees it: any other is a path with nothing behind it. */
  const classOf = async (req) => boardClass(db, visibleRecord(db, await classScope(db, req), "class", idOf(req.params.id)));
  /** Whether curriculum `curriculumId` is a subject of the table of lessons that holds for the class `klass` (`regulations`). */
  const hasSubject = (klass, curriculumId) => getProgramme(db, klass.programme.id, null, { entry: klass.cohort.entry }).subjects.some((subject) => subject.curriculumId === curriculumId);
  /**
   * The class of a write to its planning of curriculum `curriculumId`,
   * refused unless the session changes that subject there (`layerRights`) and
   * the curriculum is a subject of the class's programme.
   */
  const layerOf = async (req, curriculumId) => {
    const klass = await classOf(req);
    if (!hasSubject(klass, curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    if (!layerRights(db, await whoOf(req), klass, [curriculumId]).subjects.includes(curriculumId)) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
    return klass;
  };
  /**
   * What a write on a board changes, by the route it came in on: the line of
   * `/programmes/:id/lines/:line/...`, which the session has to be allowed to
   * change and whose curriculum has to be a subject of the programme, or the
   * planning of the class of `/classes/:id/curriculum/...` in curriculum
   * `curriculumId`. Answers `{ target, shown, programmeId, record }`:
   * `target` for `withLineChange`, `shown` the board to answer, `record` what
   * its Undo is kept under.
   */
  const layerTarget = async (req, curriculumId = null) => {
    if (req.params.line === undefined) {
      const klass = await layerOf(req, curriculumId);
      return { target: { cohort: klass.cohort, curriculumId }, shown: { classId: klass.id }, programmeId: klass.programme.id, record: { kind: "class", id: klass.id } };
    }
    const programmeId = idOf(req.params.id);
    const row = await ownedLine(req, idOf(req.params.line));
    if ((curriculumId !== null && curriculumId !== row.curriculum_id) || !getProgramme(db, programmeId).subjects.some((subject) => subject.curriculumId === row.curriculum_id)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    return { target: { lineId: row.id }, shown: { programmeId, lineId: row.id }, programmeId, record: { kind: "curriculum", id: row.curriculum_id } };
  };
  /**
   * Runs `change(lineId)` in the layer `layer` (`layerTarget`) with Undo and
   * answers `{ answer, cut }`: `cut` the line a class was cut loose from by
   * this write, `{ id, name }`, else undefined.
   */
  const inLayer = (req, res, layer, change) => {
    const result = write(() => withLineChange(db, layer.target, change, onPage(req)));
    const answer = offerUndo(undo, req, res, result, layer.record);
    return { answer, ...(result.cut ? { cut: result.cut } : {}) };
  };
  /**
   * On a class's board, refuses a write that touches a semester an earlier
   * line of the class draws (`class-curriculum`, "The board of a class shows
   * each semester by the line that held in it"): `place` is where the write
   * would put the block, or null for where the block stands for the class
   * today. On a line's board there is no such semester.
   */
  const refusePast = (layer, blockId, place = null) => {
    if (!layer.target.cohort) return;
    const { cohort, curriculumId } = layer.target;
    const today = todayOf();
    const at = place ?? placesOf(db, curriculumId, effectiveLineId(db, cohort, curriculumId, today)).get(blockId) ?? null;
    write(() => refusePastSemester(db, cohort, curriculumId, at, today));
  };
  /** Both forms of a board's write: on a line of a programme's board, and on a class's board. */
  const onBoards = (method, path, fn) => {
    api(method, `/programmes/:id/lines/:line${path}`, fn);
    api(method, `/classes/:id/curriculum${path}`, fn);
  };

  api("get", "/programmes/:id/board", (req) => board(req, { programmeId: idOf(req.params.id) }));
  api("get", "/programmes/:id/lines/:line/board", (req) => board(req, { programmeId: idOf(req.params.id), lineId: idOf(req.params.line) }));
  api("get", "/classes/:id/curriculum", async (req) => board(req, { classId: (await classOf(req)).id }));

  // The school's standard: a block's grade and semester, with Undo. The curriculum's own pages move blocks through their routes.
  adminApi("put", "/programmes/:id/blocks/:block", async (req, res) => {
    const programmeId = idOf(req.params.id);
    const blockId = idOf(req.params.block);
    const curriculumId = curriculumOfBlock(db, blockId);
    if (!getProgramme(db, programmeId).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    const { grade, semester } = req.body ?? {};
    if (!Number.isInteger(grade) || !Number.isInteger(semester)) throw new InvalidInputError("exam.errors.classCurriculum.place");
    // An offered block dragged into a semester of the school's board becomes one of the school's standard there (`subject-blocks`); that is not undone here.
    if (blockOf(db, blockId).offered === 1) {
      write(() => {
        moveBlock(db, blockId, { grade, semester });
        setBlockOffered(db, blockId, false);
      });
      return { placed: semesterLabel({ grade, semester }), standard: true, ...(await board(req, { programmeId })) };
    }
    offerUndo(undo, req, res, write(() => withSchoolMove(db, blockId, () => moveBlock(db, blockId, { grade, semester }))), { kind: "curriculum", id: curriculumId, admin: true });
    return { placed: semesterLabel({ grade, semester }), ...(await board(req, { programmeId })) };
  });

  /** What a write to a layer's use of block `blockId` tells beside the board: whether the layer uses the block now, and the competences missing by it, each with the blocks that would cover it. */
  const useTold = (curriculumId, lineId, blockId, place) => ({
    used: place.used,
    offered: place.offered,
    missing: place.used ? [] : missingOf(db, curriculumId, lineId).filter((each) => each.blocks.some((block) => block.id === blockId)),
  });

  // Whether a line or a class uses a block, `{ use }` (`subject-blocks`): true takes an offered block - in `{ grade, semester }` when sent, else where it is
  // meant for - and teaches a block left out again; false gives an offered block back and leaves a block of the school's standard out. With Undo.
  onBoards("put", "/blocks/:block/use", async (req, res) => {
    const blockId = idOf(req.params.block);
    const curriculumId = curriculumOfBlock(db, blockId);
    const layer = await layerTarget(req, curriculumId);
    const body = req.body ?? {};
    const place = body.grade === undefined && body.semester === undefined ? null : { grade: body.grade, semester: body.semester };
    // Taking or leaving a block in a semester of an earlier line is refused; a place sent says where it would stand.
    refusePast(layer, blockId, place);
    let told = null;
    const { answer: placed, cut } = inLayer(req, res, layer, (lineId) => {
      const answer = setLineBlockUse(db, lineId, blockId, body.use, { place, programmeId: layer.programmeId, username: identityOf(req) });
      told = useTold(curriculumId, lineId, blockId, answer);
      return answer;
    });
    return { placed: semesterLabel(placed), ...told, ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });

  // What a line or a class uses of a block's pages and online tests, `{ items: [{ path } | { setupId }], use }` (`block-page-offers`): true takes an
  // offer and uses a page left out again, false gives an offer back and leaves a page of the standard out. All or nothing, with Undo. For a class that
  // still follows a line it cuts the class loose (`cut`). Answers `{ items, lineId }`: what the layer then uses of those sent, and the line that holds
  // the choice - for a class its own copy, which the page of a grade then shows.
  onBoards("put", "/blocks/:block/pages", async (req, res) => {
    const blockId = idOf(req.params.block);
    const layer = await layerTarget(req, curriculumOfBlock(db, blockId));
    // A block in a semester of an earlier line is read in that line, which nothing changes any more.
    refusePast(layer, blockId);
    let held = null;
    const { answer: items, cut } = inLayer(req, res, layer, (lineId) => {
      held = lineId;
      return setLineItemUse(db, lineId, blockId, req.body?.items, req.body?.use, { username: identityOf(req) });
    });
    return { items, lineId: held, ...(cut ? { cut } : {}) };
  });

  // A line's or a class's place for a block, `{ grade, semester }`, or `{ school: true }` for the school's again; with Undo.
  // For an offered block a place takes it and `{ school: true }` gives it back.
  onBoards("put", "/blocks/:block", async (req, res) => {
    const blockId = idOf(req.params.block);
    const layer = await layerTarget(req, curriculumOfBlock(db, blockId));
    const body = req.body ?? {};
    const place = body.school === true ? null : { grade: body.grade, semester: body.semester };
    // Into a semester of an earlier line nothing is moved: not by a place, and not by the way back to the school's.
    refusePast(layer, blockId, place ?? blockOf(db, blockId));
    let told = null;
    const { answer: placed, cut } = inLayer(req, res, layer, (lineId) => {
      const answer = setLineBlock(db, lineId, blockId, place, { programmeId: layer.programmeId, username: identityOf(req) });
      told = useTold(layer.target.curriculumId ?? curriculumOfBlock(db, blockId), lineId, blockId, answer);
      return answer;
    });
    return { placed: semesterLabel(placed), ...told, ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });

  // The line a class follows in a subject (`curriculum-lines`, `line-takeover`). Without `from` for the whole stretch that holds today: a class
  // planned for itself is told what it loses first, and follows only with `confirm`. With `from`, an ISO day, from that day on: the line followed
  // so far stays for the time before, nothing is lost and nothing is confirmed; with Undo, and the answer carries the comparison's counts.
  api("put", "/classes/:id/curriculum/subjects/:curriculum/line", async (req, res) => {
    const curriculumId = idOf(req.params.curriculum);
    const klass = await layerOf(req, curriculumId);
    const lineId = req.body?.lineId;
    if (!Number.isInteger(lineId)) throw new NotFoundError("exam.errors.lines.none");
    const today = todayOf();
    if (req.body?.from !== undefined && req.body.from !== null) {
      const change = () => changeLineFrom(db, klass.cohort, curriculumId, lineId, req.body.from, onPage(req), { today });
      const { line, ...told } = offerUndo(undo, req, res, write(() => withStretchChange(db, klass.cohort, curriculumId, change)), { kind: "class", id: klass.id });
      const counts = compareLine(db, klass.cohort, curriculumId, { today }).counts;
      return { ...told, followed: true, counts, followedLine: { ...line, owners: namedOwners(line.owners, people()) }, ...(await board(req, { classId: klass.id })) };
    }
    const answer = write(() => followLine(db, klass.cohort, curriculumId, lineId, { confirm: req.body?.confirm === true, today }, onPage(req)));
    // `line` is the key date's place in a board's answer: the line followed is named `followedLine`.
    const { line, ...told } = answer;
    return { ...told, followedLine: { ...line, owners: namedOwners(line.owners, people()) }, ...(await board(req, { classId: klass.id })) };
  });

  // The comparison of a takeover (`line-takeover`): with `?line=<id>&date=<day>` what a change to that line from that day on would give - refused
  // for a day a change would not accept -, without them that of the class's last change. For every teacher who sees the class; it changes nothing.
  api("get", "/classes/:id/curriculum/subjects/:curriculum/comparison", async (req) => {
    const curriculumId = idOf(req.params.curriculum);
    const klass = await classOf(req);
    if (!hasSubject(klass, curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    const today = todayOf();
    const heldBy = dateOf(req) ?? today;
    // The class's course of the current school year in the subject: where a block held already is marked as done earlier.
    const course = coursesOfCohort(db, klass.cohort, curriculumId).find((each) => each.year.current && !each.year.closed) ?? null;
    const told = (answer) => (answer.change ? { ...answer, course: course ? { id: course.id, subject: course.subject } : null } : answer);
    if (req.query?.line === undefined) return told(compareLine(db, klass.cohort, curriculumId, { heldBy, today }));
    const line = lineRow(db, idOf(String(req.query.line)));
    if (line.name === null || line.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
    const day = write(() => checkChangeDay(db, klass.cohort, curriculumId, typeof req.query.from === "string" ? req.query.from : today, today));
    return told(compareLine(db, klass.cohort, curriculumId, { lineId: line.id, date: day, heldBy, today }));
  });

  // The day of the last change of a class's line, `{ from }`; with Undo.
  api("put", "/classes/:id/curriculum/subjects/:curriculum/line/from", async (req, res) => {
    const curriculumId = idOf(req.params.curriculum);
    const klass = await layerOf(req, curriculumId);
    const change = () => moveLineChange(db, klass.cohort, curriculumId, req.body?.from, onPage(req), { today: todayOf() });
    const told = offerUndo(undo, req, res, write(() => withStretchChange(db, klass.cohort, curriculumId, change)), { kind: "class", id: klass.id });
    return { ...told, ...(await board(req, { classId: klass.id })) };
  });

  // Takes the last change of a class's line back. A class planned for itself since is told what goes first, and it goes only with `confirm`. Cannot be undone.
  api("delete", "/classes/:id/curriculum/subjects/:curriculum/line/change", async (req) => {
    const curriculumId = idOf(req.params.curriculum);
    const klass = await layerOf(req, curriculumId);
    const confirm = req.body?.confirm === true || req.query?.confirm === "true";
    const { follows, ...told } = write(() => takeBackLineChange(db, klass.cohort, curriculumId, { confirm, today: todayOf() }));
    return { ...told, ...(follows ? { follows: { ...follows, line: follows.line ? { ...follows.line, owners: namedOwners(follows.line.owners, people()) } : null } } : {}), ...(await board(req, { classId: klass.id })) };
  });

  // What a block needs, by the ids of the blocks, as a whole; the school's, for every class.
  adminApi("put", "/curriculum-blocks/:id/needs", async (req, res) => {
    const blockId = idOf(req.params.id);
    const curriculumId = curriculumOfBlock(db, blockId);
    const needs = offerUndo(undo, req, res, write(() => withBlockNeedsChange(db, blockId, () => setBlockNeeds(db, blockId, req.body?.needs, { username: identityOf(req) }))), { kind: "curriculum", id: curriculumId, admin: true });
    return { needs };
  });

  // ------------------------------------------------- competences on the board

  // The school's standard holds no competences (`curriculum-lines`): they are entered in a line or for a class.
  // A new competence of the layer; with `blockId` the block covers it at once.
  onBoards("post", "/subjects/:curriculum/competences", async (req, res) => {
    const curriculumId = idOf(req.params.curriculum);
    const layer = await layerTarget(req, curriculumId);
    const { blockId, ...input } = req.body ?? {};
    const { answer: added, cut } = inLayer(req, res, layer, (lineId) => {
      const id = addCompetence(db, lineId, input, onPage(req));
      if (blockId !== undefined && blockId !== null) setCover(db, lineId, blockId, id, true);
      return id;
    });
    return { added, ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });
  onBoards("patch", "/competences/:competence", async (req, res) => {
    const id = idOf(req.params.competence);
    const layer = await layerTarget(req, curriculumOfCompetence(db, id));
    const { cut } = inLayer(req, res, layer, (lineId) => updateCompetence(db, lineId, id, { name: req.body?.name, description: req.body?.description }, onPage(req)));
    return { ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });
  // Out of the layer, with its links and ticks there; the gradebook's ticks go only when no other line holds it.
  onBoards("delete", "/competences/:competence", async (req, res) => {
    const id = idOf(req.params.competence);
    const layer = await layerTarget(req, curriculumOfCompetence(db, id));
    const { answer: removed, cut } = inLayer(req, res, layer, (lineId) => removeCompetence(db, lineId, id));
    return { ...removed, ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });
  // What a block covers: `{ competenceId, covered }` adds or takes one away, `{ competences }` replaces them all.
  onBoards("put", "/blocks/:block/competences", async (req, res) => {
    const blockId = idOf(req.params.block);
    const layer = await layerTarget(req, curriculumOfBlock(db, blockId));
    const body = req.body ?? {};
    refusePast(layer, blockId);
    const { answer: covered, cut } = inLayer(req, res, layer, (lineId) => (body.competences !== undefined ? setBlockCompetences(db, lineId, blockId, body.competences) : setCover(db, lineId, blockId, body.competenceId, body.covered)));
    return { covered, ...(cut ? { cut } : {}), ...(await board(req, layer.shown)) };
  });

  // ------------------------------------------------------------------- pages

  // `title` names the page in the breadcrumb: the board of the school and of a line is no class's.
  const page = (path, title, element, { kind = "class-curriculum", current = "board" } = {}) =>
    router.get(
      path,
      teacherPage,
      handle(async (req, res) => {
        const { params, context } = await element(req);
        res.send(await teacherShell({ db, startPage, req, title, context, kind, params, current }));
      })
    );
  page("/programmes/:id", (t) => t("exam.pages.curriculumBoard"), async (req) => {
    const programme = getProgramme(db, idOf(req.params.id));
    // `?line=<id>` shows that line; one that is none of the programme's subjects shows the school's standard.
    const lineId = /^[1-9]\d{0,9}$/.test(String(req.query?.line ?? "")) ? Number(req.query.line) : null;
    return { params: { programme: String(programme.id), ...(lineId === null ? {} : { line: String(lineId) }), ...(yearOf(req) === null ? {} : { from: String(yearOf(req)) }) }, context: contextFromQuery(req.query) };
  });
  // The programme's regulations side by side (`regulations`); what changes something is an admin's.
  page(
    "/programmes/:id/regulations",
    (t) => t("exam.pages.regulations"),
    async (req) => ({ params: { programme: String(getProgramme(db, idOf(req.params.id)).id) }, context: contextFromQuery(req.query) }),
    { kind: "regulations", current: "regulations" }
  );
  // Coverage of a programme (`legal-competence-floor`): read-only, with the bar's choice kept.
  page(
    "/programmes/:id/coverage",
    (t) => t("exam.pages.coverage"),
    async (req) => ({ params: { programme: String(getProgramme(db, idOf(req.params.id)).id) }, context: contextFromQuery(req.query) }),
    { kind: "coverage", current: "coverage" }
  );
  page("/classes/:id/curriculum", (t) => t("exam.pages.classCurriculum"), async (req) => {
    const klass = await classOf(req);
    return { params: { programme: String(klass.programme.id), class: String(klass.id) }, context: { classId: klass.id } };
  });
}
