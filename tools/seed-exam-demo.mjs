import { openDatabase } from "../exam/db.js";
import { createClass, createCourse, createYear, getCourse, setCourseLessons } from "../exam/classes.js";
import { parsePeriods, viennaLocal } from "../exam/client/periods.js";
import { addEntry } from "../exam/plan.js";

const demoPeriods = "1=08:00-08:45,2=08:50-09:35,3=09:50-10:35";
const periods = parsePeriods(process.env.SCHOOL_PERIODS || demoPeriods);
if (!periods.some(({ n }) => n === 1)) throw new Error("The exam demo needs period 1 in SCHOOL_PERIODS.");

const today = viennaLocal(new Date()).date;
const [year, month] = today.split("-").map(Number);
const startsYear = month >= 9 ? year : year - 1;
const yearName = `${startsYear}/${String(startsYear + 1).slice(-2)}`;
const startsOn = `${startsYear}-09-01`;
const summerStartsOn = `${startsYear + 1}-02-01`;
const endsOn = `${startsYear + 1}-08-31`;

const { db } = openDatabase();
try {
  const found = db
    .prepare(
      `SELECT y.id AS yearId, c.id AS classId, k.id AS courseId
       FROM school_year y JOIN class c ON c.school_year_id = y.id
       JOIN course k ON k.class_id = c.id
       WHERE y.name = ? AND c.name = '4ahif' AND k.subject = 'Informatik'`
    )
    .get(yearName);

  if (found) {
    const complete =
      db.prepare("SELECT 1 FROM roster_entry WHERE class_id = ? AND username = 'student' AND left_at IS NULL").get(found.classId) &&
      db.prepare("SELECT COUNT(*) AS n FROM course_lesson WHERE course_id = ?").get(found.courseId).n === 3 &&
      db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE course_id = ? AND text IN ('Variablen und Datentypen', 'Relationale Datenbanken', 'Projektarbeit: Mini-Apps')").get(found.courseId).n === 3;
    if (!complete) throw new Error("The exam demo data is only partially present; refusing to change an existing database.");
    console.log(`Exam demo already seeded. Open /exam/my/courses/${found.courseId}/plan as student.`);
  } else {
    const existing = ["school_year", "class", "student", "course"].some(
      (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n > 0
    );
    if (existing) throw new Error("The exam demo seed only runs on an empty exam database.");

    const yearRecord = createYear(db, { name: yearName, startsOn, summerStartsOn, endsOn });
    const teacherDirectory = [{ username: "teacher", firstName: "Tea", lastName: "Cher", roles: { teacher: true } }];
    const klass = createClass(db, yearRecord.id, {
      name: "4AHIF",
      students: [{ username: "student", givenName: "Stu", familyName: "Dent" }],
      teachers: ["teacher"],
      directory: teacherDirectory,
    });
    const course = createCourse(db, klass.id, { subject: "Informatik", language: "de" });
    const lessons = [
      { weekday: 1, period: 1, label: "Programmieren", teachers: ["teacher"] },
      { weekday: 3, period: 2, label: "Datenbanken", teachers: ["teacher"] },
      { weekday: 5, period: 1, label: "Projektwerkstatt", teachers: ["teacher"] },
    ];
    setCourseLessons(db, course.id, lessons, periods);

    const startWeekday = new Date(`${startsOn}T00:00:00Z`).getUTCDay();
    const mondayOffset = (8 - startWeekday) % 7;
    const monday = new Date(Date.parse(`${startsOn}T00:00:00Z`) + mondayOffset * 86400000);
    for (const [offset, period, text] of [
      [0, 1, "Variablen und Datentypen"],
      [2, 2, "Relationale Datenbanken"],
      [4, 1, "Projektarbeit: Mini-Apps"],
    ]) {
      const date = new Date(monday.getTime() + offset * 86400000).toISOString().slice(0, 10);
      addEntry(db, getCourse(db, course.id), periods, { date, period, text });
    }

    console.log(`Exam demo seeded. Open /exam/my/courses/${course.id}/plan as student.`);
  }
} finally {
  db.close();
}
