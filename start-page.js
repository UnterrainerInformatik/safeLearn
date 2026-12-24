/**
 * What a reader starts with (`reader-lesson-log-entry`, design D4): pure
 * functions over the preferences and the reader's courses, so that the root,
 * the settings menu and the top bar decide alike.
 *
 * The preference `st` is `h` (the start page), `l` (the lesson log) or `v` (the
 * last visited page), and absent for a reader who never chose.
 */

const starts = ["h", "l", "v"];

/** `value` when it is a choice of what to start with, or undefined: never chosen. */
export const startOf = (value) => (starts.includes(value) ? value : undefined);

/** The students' page of a course's lesson log. */
export const lessonLogPage = (course) => `/exam/my/courses/${course.id}/plan`;

/** The course remembered as `gc` when it is one of `courses`, else the first of them; undefined without any. */
export const rememberedCourse = (courses, gc) => courses.find((course) => course.id === Number(gc)) ?? courses[0];

/**
 * What applies to the reader: `h`, `l` or `v`. `studentCourses` are the courses
 * with a lesson log they reach as a student, the next lesson first; empty for a
 * session acting as a teacher. Without one there is no lesson log to start with.
 */
export function startChoice({ st, sl, studentCourses }) {
  const chosen = startOf(st) ?? (studentCourses.length > 0 ? "l" : Number(sl) === 1 ? "v" : "h");
  return chosen === "l" && studentCourses.length === 0 ? "h" : chosen;
}

/** The address the instance's root leads to. */
export function startTarget({ st, sl, lastVisitedUrl, studentCourses, gc, startPage }) {
  const choice = startChoice({ st, sl, studentCourses });
  if (choice === "l") return lessonLogPage(rememberedCourse(studentCourses, gc));
  return (choice === "v" && lastVisitedUrl) || startPage;
}
