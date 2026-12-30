/**
 * The school of the checks of planned graded work (assessments-from-planning):
 * a corpus with one page of each kind, a question pool with two units, and a
 * course that uses a curriculum and one of its lesson plans. The year lies far
 * ahead, because a sitting is created against the real clock.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { addToRoster, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { addBlock, addItems, createCurriculum, getCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createForecast, setForecast } from "../exam/forecast.js";
import { planOf } from "../exam/plan.js";
import { createCategory, createQuestion } from "../exam/pool-edit.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons } from "./exam-fixtures.js";

export const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35");
export const year2036 = { name: "2036/37", startsOn: "2036-09-15", summerStartsOn: "2037-02-23", endsOn: "2037-07-10" };
/** The Mondays of the first weeks: the course has the periods 1, 4 and 5 then. */
export const mondays = ["2036-09-15", "2036-09-22", "2036-09-29", "2036-10-06"];
export const pages = {
  acid: "TOPICS/WMC 5/(01) Architecture/(01) ACID, BASE and Event Sourcing (PRES).md",
  cqrs: "TOPICS/WMC 5/(01) Architecture/(02) CQRS (PRES).md",
  homework: "TOPICS/WMC 5/(01) Architecture/(02) CDI (HW).md",
  shorttest: "TOPICS/WMC 5/(01) Architecture/(02) Quickie CDI (STST).md",
  test: "TOPICS/WMC 5/(01) Architecture/(03) Test 1 (MTST).md",
  project: "TOPICS/WMC 5/(01) Architecture/(04) Web Shop (PROJ).md",
  handout: "TOPICS/WMC 5/(01) Architecture/(02) CDI (HAND).md",
};
export const at = (date, time = "07:00") => new Date(viennaInstant(date, time)).toISOString();

/** Opens a fresh corpus and database: `{ db, corpus, write, close }`. */
export async function openPlanned() {
  const corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-planned-corpus-"));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-planned-"));
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), text);
  };
  for (const file of Object.values(pages)) write(file, "# Page\n\nSome work to do.\n");
  await scanFiles("md/", corpus);
  const dbPath = path.join(dir, "exam.sqlite");
  const { db } = openDatabase(dbPath);
  return {
    db,
    dbPath,
    corpus,
    write,
    rescan: () => scanFiles("md/", corpus),
    remove: (file) => fs.rmSync(path.join(corpus, file)),
    close() {
      db.close();
      for (const each of [dir, corpus]) fs.rmSync(each, { recursive: true, force: true });
    },
  };
}

/** Adds `count` single-choice questions to the category `categoryId`; answers their ids. */
export function addQuestions(db, categoryId, count, input = {}) {
  return Array.from({ length: count }, (_, index) =>
    createQuestion(db, {
      categoryId,
      type: "multichoice",
      nameDe: `Frage ${index + 1}`,
      nameEn: `Question ${index + 1}`,
      textDe: "<p>Was?</p>",
      textEn: "<p>What?</p>",
      answers: [
        { textDe: "<p>Ja</p>", textEn: "<p>Yes</p>", correct: true },
        { textDe: "<p>Nein</p>", textEn: "<p>No</p>", correct: false },
      ],
      ...input,
    }).question.id
  );
}

/** The pool `WMC 5 / Architecture` with the units ACID, holding `questions` questions, and CQRS, holding none. */
export function pool(db, questions = 6) {
  const category = (parentId, name) => createCategory(db, { parentId, nameDe: name, nameEn: name }).id;
  const year = category(null, "WMC 5");
  const topic = category(year, "Architecture");
  const acid = category(topic, "(01) ACID, BASE and Event Sourcing");
  const cqrs = category(topic, "(02) CQRS");
  return { year, topic, acid, cqrs, questions: addQuestions(db, acid, questions) };
}

/**
 * 2036/37 with 5AHIF and its course WMC, taught by `amaier` on Mondays in the
 * periods 1, 4 and 5, one student on the roster. Its curriculum `WMC 5` holds
 * `items` in one block, its lesson plan the `lessons` given: lists of entries,
 * an item by its index in `items`, a text or `{ path }`.
 */
export function plannedSchool(db, { items = [], lessons = [], roster = ["if150001"], weights } = {}) {
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "5AHIF" });
  for (const username of roster) addToRoster(db, klass.id, { username, name: "Anna Aigner" });
  const curriculum = createCurriculum(db, { name: "WMC 5" });
  const block = addBlock(db, curriculum.id, { grade: 5, semester: 1, title: "Architecture" }).blocks[0];
  if (items.length > 0) addItems(db, block.id, { items });
  const itemsNow = () => getCurriculum(db, curriculum.id).blocks[0].items;
  const created = createCourse(db, klass.id, { subject: "WMC", ...(weights ? { weights } : {}) });
  enterLessons(db, created.id, "amaier", [1, 4, 5].map((period) => ({ weekday: 1, period })), periods);
  const lp = createForecast(db, curriculum.id, { grade: 5, name: "WMC 5" }).id;
  const entryOf = (entry) => (typeof entry === "number" ? { itemId: itemsNow()[entry].id } : typeof entry === "string" ? { text: entry } : entry);
  if (lessons.length > 0) setForecast(db, { forecastId: lp }, { firstSemester: lessons.map((entries) => ({ entries: entries.map(entryOf) })), secondSemester: [] });
  updateCourse(db, created.id, { curriculumId: curriculum.id, forecastId: lp });
  const course = () => getCourse(db, created.id);
  const plan = (when = at(mondays[0])) => planOf(db, course(), periods, { at: when });
  const lesson = (date, period, when) => plan(when).weeks.flatMap((week) => week.lessons).find((candidate) => candidate?.date === date && candidate.period === period);
  return { year, klass, curriculum, block, items: itemsNow, course, lp, plan, lesson };
}
