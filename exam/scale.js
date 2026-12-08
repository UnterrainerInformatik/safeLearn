/**
 * The stored part of a course's grading scale (`gradebook`, mcp-write-tools
 * D3): the default a new course starts with and the write of a course's rows.
 * Apart from `gradebook.js`, so `classes.js` can give a new or copied course
 * its scale without importing the gradebook. Reading and changing a scale is
 * `gradebook.js`'s (`readScale`, `updateScale`).
 */

/** The scale a new course starts with, in percent: from 88 a 1, from 75 a 2, from 63 a 3, from 50 a 4, below a 5. */
export const defaultScale = Object.freeze(
  [
    { grade: 1, minPercent: 88 },
    { grade: 2, minPercent: 75 },
    { grade: 3, minPercent: 63 },
    { grade: 4, minPercent: 50 },
    { grade: 5, minPercent: 0 },
  ].map((row) => Object.freeze(row))
);

/** Whether the database holds scales per course yet (migration 030); one before it still has the global one. */
function hasCourseScales(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'course_scale'").get());
}

/**
 * The stored scale of the course `courseId`, best grade first:
 * `[{ grade, minPercent }]`, empty for none. A database before migration 030
 * answers its global scale for every course, as it graded then.
 */
export function storedScale(db, courseId) {
  if (!hasCourseScales(db)) {
    return db
      .prepare("SELECT grade, min_percent FROM grading_scale ORDER BY grade")
      .all()
      .map((row) => ({ grade: row.grade, minPercent: row.min_percent }));
  }
  return db
    .prepare("SELECT grade, min_percent FROM course_scale WHERE course_id = ? ORDER BY grade")
    .all(courseId)
    .map((row) => ({ grade: row.grade, minPercent: row.min_percent }));
}

/** Gives the course `courseId` the scale `scale` (`[{ grade, minPercent }]`), replacing the one it had. */
export function writeScale(db, courseId, scale = defaultScale) {
  // A database before migration 030 has no scale per course; the migration gives every course one.
  if (!hasCourseScales(db)) return;
  const write = db.prepare(
    "INSERT INTO course_scale (course_id, grade, min_percent) VALUES (?, ?, ?) ON CONFLICT (course_id, grade) DO UPDATE SET min_percent = excluded.min_percent"
  );
  for (const row of scale) write.run(courseId, row.grade, row.minPercent);
}
