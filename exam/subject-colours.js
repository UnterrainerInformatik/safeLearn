/**
 * The colour family of a subject (`reader-course-colours`, design D1, D2):
 * given once by its name, and the same in every class and every school year.
 * The colours themselves are the theme's (css/tokens.css, `--sl-course-*`).
 */

/** The families in the order they are given. */
export const colourFamilies = Object.freeze(["orange", "blue", "green", "violet", "pink", "teal"]);

/** The subjects with a family of preference, by `subjectKey`. */
const preferred = new Map([
  ["wmc", "orange"],
  ["pos", "blue"],
  ["pose", "blue"],
]);

/** A subject's name as it is compared and stored, without regard to case and to spaces around it. */
const subjectKey = (subject) => subject.trim().toLowerCase();

/** Whether the database has the families yet: a migration before theirs runs on courses too. */
function hasSubjectColours(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'subject_colour'").get());
}

/** The family of every subject that has one, as a function of the subject's name; null for one without. */
export function subjectFamilies(db) {
  const given = hasSubjectColours(db) ? db.prepare("SELECT subject, family FROM subject_colour").all() : [];
  const families = new Map(given.map((row) => [row.subject, row.family]));
  return (subject) => families.get(subjectKey(subject)) ?? null;
}

/**
 * Gives every subject of a course that has no family yet its own: the one of
 * preference, else the one the fewest subjects have, the first in order among
 * several. The subjects most courses teach come first, so they share last, and
 * preferences before all, so that no other subject takes theirs for a free one.
 * A family once given stays; calling this again changes nothing.
 *
 * A curriculum is the subject of its name (`reader-course-colours`, "A
 * curriculum has the colour family of the subject of its name"): one whose
 * name no course carries gets a family as a new subject does, after the
 * subjects courses teach, and a course of that subject created later has the
 * same.
 */
export function giveSubjectColours(db) {
  if (!hasSubjectColours(db)) return;
  const familyOf = subjectFamilies(db);
  const courses = new Map();
  for (const { subject } of db.prepare("SELECT subject FROM course").all()) {
    if (familyOf(subject) === null) courses.set(subjectKey(subject), (courses.get(subjectKey(subject)) ?? 0) + 1);
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'curriculum'").get()) {
    for (const { name } of db.prepare("SELECT name FROM curriculum ORDER BY id").all()) {
      if (familyOf(name) === null && !courses.has(subjectKey(name))) courses.set(subjectKey(name), 0);
    }
  }
  if (courses.size === 0) return;
  const missing = [...courses].sort(([a, inA], [b, inB]) => preferred.has(b) - preferred.has(a) || inB - inA || (a < b ? -1 : 1)).map(([subject]) => subject);
  const subjects = new Map(colourFamilies.map((family) => [family, 0]));
  for (const row of db.prepare("SELECT family, count(*) AS n FROM subject_colour GROUP BY family").all()) subjects.set(row.family, row.n);
  const insert = db.prepare("INSERT INTO subject_colour (subject, family) VALUES (?, ?)");
  for (const subject of missing) {
    const family = preferred.get(subject) ?? colourFamilies.reduce((least, each) => (subjects.get(each) < subjects.get(least) ? each : least));
    insert.run(subject, family);
    subjects.set(family, subjects.get(family) + 1);
  }
}
