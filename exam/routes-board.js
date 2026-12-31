/**
 * Routes of the study programmes and of the board (`study-programmes`,
 * `class-curriculum`): the programmes for every teacher to read and an admin
 * to write, the board of a programme for the school's standard and for a
 * class, and the writes of a class's layer and of the needs.
 *
 * The gates are here and nowhere else (class-curriculum design 6, 7): the
 * school's standard, the programmes and the needs are an admin's; a class's
 * layer of a subject is an admin's and that of a teacher who sees the class
 * and whom the timetable names in the subject there. A class the session does
 * not see is a path with nothing behind it. Students are refused everything.
 */

import { contextFromQuery, teacherShell } from "./bar.js";
import { boardClass, boardOf, layerRights, withSchoolMove } from "./class-board.js";
import { semesterLabel, setBlockNeeds, setClassBlock, withBlockNeedsChange, withClassBlockChange } from "./class-curriculum.js";
import { asRefusal, ForbiddenError, InvalidInputError, NotFoundError, visibleRecord } from "./classes.js";
import {
  addClassCompetence,
  addCompetence,
  curriculumOfClassCompetence,
  curriculumOfCompetence,
  removeClassCompetence,
  setClassCompetence,
  updateClassCompetence,
  updateCompetence,
  withClassCompetenceChange,
} from "./competences.js";
import { curriculumOfBlock, moveBlock } from "./curriculum.js";
import { actsAsAdmin, classScope, identityOf, requireAdmin, requireTeacher, teacherPage } from "./gate.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme, withProgrammeChange } from "./programmes.js";
import { createUndoStore, offerUndo, withoutCompetence } from "./undo.js";

/** A record id; anything but a positive integer names nothing. */
function idOf(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** The key date of a request: an ISO date of its query, or null for today. */
const dateOf = (req) => (typeof req.query?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) && !Number.isNaN(Date.parse(req.query.date)) ? req.query.date : null);

export function registerBoardRoutes(router, { db, handle, startPage, undo = createUndoStore(), clock }) {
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

  // ----------------------------------------------------------------- the board

  /** The board a write answers: the one the page shows, with its key date. */
  const board = async (req, shown) => boardOf(db, { ...shown, date: dateOf(req) }, await whoOf(req), { clock });
  /** The class of a class's board, as far as the session sees it: any other is a path with nothing behind it. */
  const classOf = async (req) => boardClass(db, visibleRecord(db, await classScope(db, req), "class", idOf(req.params.id)));
  /**
   * The class of a write to its layer of curriculum `curriculumId`, refused
   * unless the session changes that layer (`layerRights`) and the curriculum
   * is a subject of the class's programme.
   */
  const layerOf = async (req, curriculumId) => {
    const klass = await classOf(req);
    const subjects = getProgramme(db, klass.programme.id).subjects.map((subject) => subject.curriculumId);
    if (!subjects.includes(curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    if (!layerRights(db, await whoOf(req), klass, [curriculumId]).subjects.includes(curriculumId)) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
    return klass;
  };

  api("get", "/programmes/:id/board", (req) => board(req, { programmeId: idOf(req.params.id) }));
  api("get", "/classes/:id/curriculum", async (req) => board(req, { classId: (await classOf(req)).id }));

  // The school's standard: a block's grade and semester, with Undo. The curriculum's own pages move blocks through their routes.
  adminApi("put", "/programmes/:id/blocks/:block", async (req, res) => {
    const programmeId = idOf(req.params.id);
    const blockId = idOf(req.params.block);
    const curriculumId = curriculumOfBlock(db, blockId);
    if (!getProgramme(db, programmeId).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    const { grade, semester } = req.body ?? {};
    if (!Number.isInteger(grade) || !Number.isInteger(semester)) throw new InvalidInputError("exam.errors.classCurriculum.place");
    offerUndo(undo, req, res, write(() => withSchoolMove(db, blockId, () => moveBlock(db, blockId, { grade, semester }))), { kind: "curriculum", id: curriculumId, admin: true });
    return { placed: semesterLabel({ grade, semester }), ...(await board(req, { programmeId })) };
  });

  // A class's place for a block, `{ grade, semester }`, or `{ school: true }` for the school's again; with Undo.
  api("put", "/classes/:id/curriculum/blocks/:block", async (req, res) => {
    const blockId = idOf(req.params.block);
    const klass = await layerOf(req, curriculumOfBlock(db, blockId));
    const body = req.body ?? {};
    const place = body.school === true ? null : { grade: body.grade, semester: body.semester };
    const change = () => setClassBlock(db, { cohort: klass.cohort, programmeId: klass.programme.id }, blockId, place, { username: identityOf(req) });
    const placed = offerUndo(undo, req, res, write(() => withClassBlockChange(db, klass.cohort, blockId, change)), { kind: "class", id: klass.id });
    return { placed: semesterLabel(placed), ...(await board(req, { classId: klass.id })) };
  });

  // What a block needs, by the ids of the blocks, as a whole; the school's, for every class.
  adminApi("put", "/curriculum-blocks/:id/needs", async (req, res) => {
    const blockId = idOf(req.params.id);
    const curriculumId = curriculumOfBlock(db, blockId);
    const needs = offerUndo(undo, req, res, write(() => withBlockNeedsChange(db, blockId, () => setBlockNeeds(db, blockId, req.body?.needs, { username: identityOf(req) }))), { kind: "curriculum", id: curriculumId, admin: true });
    return { needs };
  });

  // ------------------------------------------------- competences on the board

  // The school's competences, changed on the school's standard: an admin's, like on the curriculum's page.
  adminApi("post", "/programmes/:id/subjects/:curriculum/competences", async (req) => {
    const programmeId = idOf(req.params.id);
    const added = write(() => addCompetence(db, idOf(req.params.curriculum), req.body ?? {}, onPage(req)));
    return { added, ...(await board(req, { programmeId })) };
  });
  adminApi("patch", "/programmes/:id/competences/:competence", async (req) => {
    const programmeId = idOf(req.params.id);
    const id = idOf(req.params.competence);
    write(() => updateCompetence(db, id, { name: req.body?.name }, onPage(req)));
    return board(req, { programmeId });
  });
  adminApi("delete", "/programmes/:id/competences/:competence", async (req, res) => {
    const programmeId = idOf(req.params.id);
    const id = idOf(req.params.competence);
    const curriculumId = curriculumOfCompetence(db, id);
    const removed = offerUndo(undo, req, res, write(() => withoutCompetence(db, id)), { kind: "curriculum", id: curriculumId, admin: true });
    return { ...removed, ...(await board(req, { programmeId })) };
  });

  // A class's layer: its wording of a competence of the school, a strike and its return, and its own competences.
  api("post", "/classes/:id/curriculum/subjects/:curriculum/competences", async (req) => {
    const curriculumId = idOf(req.params.curriculum);
    const klass = await layerOf(req, curriculumId);
    const added = write(() => addClassCompetence(db, klass.cohort, curriculumId, req.body ?? {}, onPage(req)));
    return { added, ...(await board(req, { classId: klass.id })) };
  });
  api("patch", "/classes/:id/curriculum/competences/:competence", async (req, res) => {
    const id = idOf(req.params.competence);
    const seen = await classOf(req);
    const { curriculumId, own } = curriculumOfClassCompetence(db, seen.cohort, id);
    const klass = await layerOf(req, curriculumId);
    const body = req.body ?? {};
    if (own) write(() => updateClassCompetence(db, klass.cohort, id, { name: body.name, description: body.description }, onPage(req)));
    else {
      // `school: true` returns it to the school's: its wording and, struck, its place among the class's.
      const values = body.school === true ? { name: null, description: null, struck: false } : { name: body.name, description: body.description, struck: body.struck };
      offerUndo(undo, req, res, write(() => withClassCompetenceChange(db, klass.cohort, curriculumId, () => setClassCompetence(db, klass.cohort, id, values, onPage(req)))), { kind: "class", id: klass.id });
    }
    return board(req, { classId: klass.id });
  });
  // Removing a competence of the school strikes it for the class; the class's own goes with its ticks.
  api("delete", "/classes/:id/curriculum/competences/:competence", async (req, res) => {
    const id = idOf(req.params.competence);
    const seen = await classOf(req);
    const { curriculumId, own } = curriculumOfClassCompetence(db, seen.cohort, id);
    const klass = await layerOf(req, curriculumId);
    if (own) return { ...write(() => removeClassCompetence(db, klass.cohort, id)), ...(await board(req, { classId: klass.id })) };
    offerUndo(undo, req, res, write(() => withClassCompetenceChange(db, klass.cohort, curriculumId, () => setClassCompetence(db, klass.cohort, id, { struck: true }, onPage(req)))), { kind: "class", id: klass.id });
    return { struck: id, ...(await board(req, { classId: klass.id })) };
  });

  // ------------------------------------------------------------------- pages

  const page = (path, element) =>
    router.get(
      path,
      teacherPage,
      handle(async (req, res) => {
        const { params, context } = await element(req);
        res.send(await teacherShell({ db, startPage, req, title: (t) => t("exam.pages.classCurriculum"), context, kind: "class-curriculum", params, current: "curriculum" }));
      })
    );
  page("/programmes/:id", async (req) => {
    const programme = getProgramme(db, idOf(req.params.id));
    return { params: { programme: String(programme.id) }, context: contextFromQuery(req.query) };
  });
  page("/classes/:id/curriculum", async (req) => {
    const klass = await classOf(req);
    return { params: { programme: String(klass.programme.id), class: String(klass.id) }, context: { classId: klass.id } };
  });
}
