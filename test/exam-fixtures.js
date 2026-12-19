/**
 * Fixtures the exam module's checks share. Not a check itself: its name does
 * not end in `.test.js`, so the runner loads it only through an import.
 */

/**
 * Enters `username` - by default `tdent`, the teacher the route checks ask as
 * - in the class `classId` (`class-teachers`), straight in the database: a
 * teacher sees only the classes they are entered in, and the route checks are
 * about something else. On a database at a schema before the teachers' list
 * there is nothing to enter, and nothing is.
 */
export function enterTeacher(db, classId, username = "tdent") {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'class_teacher'").get()) return;
  db.prepare("INSERT OR IGNORE INTO class_teacher (class_id, username) VALUES (?, ?)").run(classId, username);
}

/**
 * Makes `lessons` (`{ weekday, period, label? }`) the lessons `username`
 * teaches in the course `courseId`, straight in the database: the checks that
 * need a timetable are about something else. As before lessons had several
 * teachers (course-lesson-teachers D1), it replaces that teacher's place in
 * the configured `periods` only: they are taken off the course's other
 * lessons there, a lesson left without a teacher goes, and colleagues stay
 * where they are. A lesson named with a `label` takes it; without one it
 * keeps the name it has. Nobody need be entered in the class. The rules of
 * entering lessons are checked through `setCourseLessons` itself.
 */
export function enterLessons(db, courseId, username, lessons, periods) {
  const key = username.toLowerCase();
  const configured = new Set(periods.map((period) => period.n));
  const mine = db.prepare("SELECT weekday, period FROM course_lesson_teacher WHERE course_id = ? AND username = ?").all(courseId, key);
  for (const { weekday, period } of mine) {
    if (!configured.has(period)) continue;
    db.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ? AND username = ?").run(courseId, weekday, period, key);
    db.prepare(
      "DELETE FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ? AND NOT EXISTS (SELECT 1 FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ?)"
    ).run(courseId, weekday, period, courseId, weekday, period);
  }
  for (const { weekday, period, label = null } of lessons) {
    db.prepare("INSERT OR IGNORE INTO course_lesson (course_id, weekday, period, label) VALUES (?, ?, ?, ?)").run(courseId, weekday, period, label || null);
    if (label) db.prepare("UPDATE course_lesson SET label = ? WHERE course_id = ? AND weekday = ? AND period = ?").run(label, courseId, weekday, period);
    db.prepare("INSERT OR IGNORE INTO course_lesson_teacher (course_id, weekday, period, username) VALUES (?, ?, ?, ?)").run(courseId, weekday, period, key);
  }
}
