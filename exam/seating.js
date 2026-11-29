/**
 * The seating plan of a class (`seating-plan`, live-view-and-seating-plan
 * design D7/D8): benches of two seats on a grid of 12 × 9 cells, and the
 * students of the class's roster on them.
 *
 * Every operation runs in one transaction and answers the whole plan, so a
 * client redraws from what the database holds after its own move, and two
 * teachers moving at once are serialised by the database - the later move
 * wins. A closed year's plan is shown and never changed: the tables' triggers
 * refuse the write, and the module answers it as a closed year (`asRefusal`).
 *
 * A seat of a student whose roster entry is marked as left - or who is on the
 * roster no more - is ignored on read, so the seat counts as free; it is
 * deleted when another student takes it. A student on the roster without a
 * seat is listed among those without one.
 */

import { ConflictError, getClass, inTransaction, InvalidInputError, NotFoundError, now } from "./classes.js";

/** The grid: 12 cells wide, 9 high. A bench covers 2 cells side by side. */
export const gridWidth = 12;
export const gridHeight = 9;
const benchWidth = 2;

/** The layout of a new plan: rows at every other grid row from the front, 5 benches each, centred. */
const defaultRows = [0, 2, 4, 6];
const defaultColumns = [1, 3, 5, 7, 9];

/** The roster students still attending, by family name, given name and username. */
function attending(db, classId) {
  return db
    .prepare(
      `SELECT r.username, s.given_name, s.family_name
       FROM roster_entry r JOIN student s ON s.username = r.username
       WHERE r.class_id = ? AND r.left_at IS NULL
       ORDER BY s.family_name COLLATE NOCASE, s.given_name COLLATE NOCASE, r.username`
    )
    .all(classId)
    .map((row) => ({ username: row.username, givenName: row.given_name, familyName: row.family_name }));
}

function hasPlan(db, classId) {
  return db.prepare("SELECT 1 FROM seating_plan WHERE class_id = ?").get(classId) !== undefined;
}

function requirePlan(db, classId) {
  if (!hasPlan(db, classId)) throw new NotFoundError("exam.errors.seating.noPlan");
}

function yearClosed(db, classId) {
  return (
    db.prepare("SELECT y.closed_at FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE c.id = ?").get(classId)?.closed_at != null
  );
}

/**
 * The plan of a class, or null for a class without one: the grid's size,
 * whether its year is closed, the benches from the front, left to right, each
 * with its two seats (a person or null), and the attending students without a
 * seat, and the class's name. `decorate` may add to the persons, as the
 * routes do with photo versions; it gets and answers a list. `photos` says
 * whether the persons carry photo versions, so the client offers the switch.
 */
export function seatingPlan(db, classId, { decorate = (people) => people, photos = false } = {}) {
  const klass = getClass(db, classId);
  if (!hasPlan(db, classId)) return null;
  const people = decorate(attending(db, classId));
  const byUsername = new Map(people.map((person) => [person.username, person]));
  const benches = db.prepare("SELECT id, x, y FROM seating_bench WHERE class_id = ? ORDER BY y, x, id").all(classId);
  const seats = db.prepare("SELECT username, bench_id, side FROM seating_seat WHERE class_id = ?").all(classId);
  const seated = new Set();
  const onBench = new Map(benches.map((bench) => [bench.id, [null, null]]));
  for (const seat of seats) {
    const person = byUsername.get(seat.username);
    // A student who left, or is on the roster no more: the seat is free.
    if (!person) continue;
    onBench.get(seat.bench_id)[seat.side] = person;
    seated.add(seat.username);
  }
  return {
    classId,
    className: klass.name,
    photos,
    width: gridWidth,
    height: gridHeight,
    yearClosed: yearClosed(db, classId),
    benches: benches.map((bench) => ({ id: bench.id, x: bench.x, y: bench.y, seats: onBench.get(bench.id) })),
    unseated: people.filter((person) => !seated.has(person.username)),
  };
}

/** A grid position from a request: whole numbers with the bench wholly on the grid. */
function position(input) {
  const { x, y } = input ?? {};
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > gridWidth - benchWidth || y > gridHeight - 1) {
    throw new InvalidInputError("exam.errors.seating.outside");
  }
  return { x, y };
}

/** Refuses a bench at `x`, `y` that would cover a cell of another bench than `except`. */
function checkFree(db, classId, { x, y }, except = null) {
  const clash = db
    .prepare("SELECT 1 FROM seating_bench WHERE class_id = ? AND y = ? AND abs(x - ?) < ? AND id IS NOT ? LIMIT 1")
    .get(classId, y, x, benchWidth, except);
  if (clash) throw new InvalidInputError("exam.errors.seating.overlap");
}

function benchOf(db, classId, benchId) {
  const bench = Number.isInteger(benchId) ? db.prepare("SELECT * FROM seating_bench WHERE id = ? AND class_id = ?").get(benchId, classId) : undefined;
  if (!bench) throw new NotFoundError("exam.errors.seating.noBench");
  return bench;
}

/** Creates the plan of a class with the default layout and every student without a seat. */
export function createSeatingPlan(db, classId, options) {
  getClass(db, classId);
  inTransaction(db, () => {
    if (hasPlan(db, classId)) throw new ConflictError("exam.errors.seating.exists");
    db.prepare("INSERT INTO seating_plan (class_id, created_at) VALUES (?, ?)").run(classId, now());
    const insert = db.prepare("INSERT INTO seating_bench (class_id, x, y) VALUES (?, ?, ?)");
    for (const y of defaultRows) for (const x of defaultColumns) insert.run(classId, x, y);
  });
  return seatingPlan(db, classId, options);
}

/** Deletes the plan of a class with its benches and seats. Answers null, the plan there is now. */
export function deleteSeatingPlan(db, classId) {
  getClass(db, classId);
  requirePlan(db, classId);
  inTransaction(db, () => db.prepare("DELETE FROM seating_plan WHERE class_id = ?").run(classId));
  return null;
}

/** Adds a bench on free cells. */
export function addBench(db, classId, input, options) {
  inTransaction(db, () => {
    requirePlan(db, classId);
    const at = position(input);
    checkFree(db, classId, at);
    db.prepare("INSERT INTO seating_bench (class_id, x, y) VALUES (?, ?, ?)").run(classId, at.x, at.y);
  });
  return seatingPlan(db, classId, options);
}

/** Moves a bench to free cells; its students move with it. */
export function moveBench(db, classId, benchId, input, options) {
  inTransaction(db, () => {
    requirePlan(db, classId);
    benchOf(db, classId, benchId);
    const at = position(input);
    checkFree(db, classId, at, benchId);
    db.prepare("UPDATE seating_bench SET x = ?, y = ? WHERE id = ?").run(at.x, at.y, benchId);
  });
  return seatingPlan(db, classId, options);
}

/** Removes a bench; its students have no seat afterwards. */
export function removeBench(db, classId, benchId, options) {
  inTransaction(db, () => {
    requirePlan(db, classId);
    benchOf(db, classId, benchId);
    db.prepare("DELETE FROM seating_seat WHERE bench_id = ?").run(benchId);
    db.prepare("DELETE FROM seating_bench WHERE id = ?").run(benchId);
  });
  return seatingPlan(db, classId, options);
}

/** `username` as an attending student of the class, or a refusal. */
function attendingStudent(db, classId, username) {
  const name = typeof username === "string" ? username.trim().toLowerCase() : "";
  const entry = db.prepare("SELECT username FROM roster_entry WHERE class_id = ? AND username = ? AND left_at IS NULL").get(classId, name);
  if (!entry) throw new NotFoundError("exam.errors.seating.notOnRoster", { username: name });
  return entry.username;
}

/**
 * Puts `username` on the seat `side` of bench `benchId`. A free seat - or
 * one of a student who left - is taken, and the student's previous seat is
 * free. On a taken seat the two swap: the other student takes the dragged
 * one's previous seat, or has none if the dragged one had none.
 */
export function placeStudent(db, classId, username, { benchId, side } = {}, options) {
  inTransaction(db, () => {
    requirePlan(db, classId);
    const student = attendingStudent(db, classId, username);
    benchOf(db, classId, benchId);
    if (side !== 0 && side !== 1) throw new InvalidInputError("exam.errors.seating.side");
    const previous = db.prepare("SELECT bench_id, side FROM seating_seat WHERE class_id = ? AND username = ?").get(classId, student);
    if (previous && previous.bench_id === benchId && previous.side === side) return;
    const occupant = db.prepare("SELECT username FROM seating_seat WHERE bench_id = ? AND side = ?").get(benchId, side);
    const stays =
      occupant &&
      db.prepare("SELECT 1 FROM roster_entry WHERE class_id = ? AND username = ? AND left_at IS NULL").get(classId, occupant.username) !== undefined;
    const remove = db.prepare("DELETE FROM seating_seat WHERE class_id = ? AND username = ?");
    const insert = db.prepare("INSERT INTO seating_seat (class_id, username, bench_id, side) VALUES (?, ?, ?, ?)");
    remove.run(classId, student);
    if (occupant) remove.run(classId, occupant.username);
    insert.run(classId, student, benchId, side);
    if (stays && previous) insert.run(classId, occupant.username, previous.bench_id, previous.side);
  });
  return seatingPlan(db, classId, options);
}

/** Takes `username`'s seat: they are among those without a seat. */
export function unseatStudent(db, classId, username, options) {
  inTransaction(db, () => {
    requirePlan(db, classId);
    const student = attendingStudent(db, classId, username);
    db.prepare("DELETE FROM seating_seat WHERE class_id = ? AND username = ?").run(classId, student);
  });
  return seatingPlan(db, classId, options);
}
