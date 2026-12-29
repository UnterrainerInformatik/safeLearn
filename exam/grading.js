/**
 * How a semester grade is proposed (`gradebook`), as pure functions: no
 * database, no clock, no request. `gradebook.js` reads the records and hands
 * them here; the unit tests call these directly.
 *
 * Every result is a fraction from 0 to 1. A category's fraction is the mean of
 * its entries weighted by their columns' weights (whole percent, 100 unless a
 * teacher changes it; column-weight D3). A category whose entries are grades
 * (`gradeCategories`) averages the grades instead and turns the mean grade
 * into a fraction on the grade curve (`gradeFraction`), so its grade is the
 * mean grade rounded, x.5 giving the better grade (grade-mean-categories D1,
 * D3). An exam counts in the categories it covers, as one more entry or in
 * their place (D11). The proposal is the mean of the category fractions
 * weighted by the course's config sheet, and the grading scale turns a
 * fraction into a grade. A category without entries is left out and the
 * remaining weights are scaled up (design.md, D7).
 *
 * The year grade is not a semester's proposal over the whole year: it combines
 * the winter semester's result and the summer semester's own by the course's
 * winter share (`yearProposal`, `year-grade`).
 */

/** The semesters of a school year. `ss`'s proposal is the grade for the whole year. */
export const semesters = Object.freeze(["ws", "ss"]);

/**
 * The category each kind of manual entry counts towards. A project's `+`/`-`
 * mark (`projectmark`) is not a key: it counts towards nothing.
 */
export const entryCategory = Object.freeze({
  test: "manualTests",
  shorttest: "shortTests",
  presentation: "presentations",
  project: "projects",
  plusminus: "participation",
  homework: "homework",
});

/** The kinds whose result is a grade from 1 to 5 the teacher types. */
const typedGradeKinds = Object.freeze(["presentation", "project", "plusminus"]);

/**
 * The categories whose entries are grades: such a category averages its
 * grades, not their fractions (grade-mean-categories D3). Known by name, so
 * one stray row never switches a category's rule.
 */
export const gradeCategories = Object.freeze(typedGradeKinds.map((kind) => entryCategory[kind]));

/**
 * The kinds of exam (grade-mean-categories D9): a determination exam, an exam
 * on request, and an oral exam the teacher requires, which computes like one
 * on request (curriculum-competences D5). They belong to no category and reach the ones they cover.
 */
export const examKinds = Object.freeze(["determinationexam", "requestexam", "teacherexam"]);

/** The two ways an exam counts in a category it covers. */
export const examModes = Object.freeze(["counts", "replaces"]);

/**
 * A fraction in basis points (0.815 → 8150), rounded to 4 decimal places, so
 * that 0.75 computed as 0.7499999999 counts as 0.75 and reaches its threshold.
 */
function basisPoints(fraction) {
  return Math.round(fraction * 10000);
}

/**
 * The grade `fraction` reaches on `scale` (a list of `{ grade, minPercent }`):
 * the best grade whose threshold it reaches. A fraction exactly on a threshold
 * gets the better grade.
 */
export function gradeFor(fraction, scale) {
  const reached = basisPoints(fraction);
  const ordered = [...scale].sort((a, b) => a.grade - b.grade);
  for (const { grade, minPercent } of ordered) {
    if (reached >= Math.round(minPercent * 100)) return grade;
  }
  return 5;
}

/** The semester an ISO date falls in, for `year` (`{ summerStartsOn }`). */
export function semesterOf(date, year) {
  return date < year.summerStartsOn ? "ws" : "ss";
}

/**
 * The entries a semester's own proposal is made of: those dated in it. The
 * summer semester counts summer entries only; the winter semester reaches the
 * year grade through `yearProposal`, not by being counted again.
 */
export function entriesOfSemester(entries, semester, year) {
  return entries.filter((entry) => semesterOf(entry.date, year) === semester);
}

/**
 * The fraction of the grade `grade` on `scale`, for any number from 1 to 5: a
 * whole grade or a mean of grades. One curve through the scale, linear between
 * its points (grade-mean-categories D1): 1.0 is 100 %, 1.5 the threshold of
 * the 1, 2.5 of the 2, 3.5 of the 3, 4.5 of the 4, and 5.0 half the threshold
 * of the 4, the middle of the 5's band. A whole grade from 2 to 5 is therefore
 * the middle of its band, and a 1 is 100 %. At a point the answer is the
 * point's own value, so a mean ending in .5 lies exactly on its threshold and
 * gets the better grade (D2).
 */
export function gradeFraction(grade, scale) {
  if (typeof grade !== "number" || !(grade >= 1 && grade <= 5)) throw new Error(`No grade from 1 to 5: ${grade}.`);
  const threshold = (step) => {
    const own = scale.find((candidate) => candidate.grade === step);
    if (!own) throw new Error(`The scale has no grade ${step}.`);
    return own.minPercent;
  };
  // In percent, as the scale is stored, so that a point is the threshold itself.
  const points = [
    [1, 100],
    [1.5, threshold(1)],
    [2.5, threshold(2)],
    [3.5, threshold(3)],
    [4.5, threshold(4)],
    [5, threshold(4) / 2],
  ];
  for (let i = 0; i < points.length; i += 1) {
    const [x, y] = points[i];
    if (grade === x) return y / 100;
    if (grade < x) {
      const [x0, y0] = points[i - 1];
      return (y0 + ((y - y0) * (grade - x0)) / (x - x0)) / 100;
    }
  }
  return points.at(-1)[1] / 100;
}

/**
 * One fraction per category that has entries: `{ category: { fraction, count } }`.
 * Each entry is `{ category, value, weight }`, `weight` its column's whole
 * percentage (100 when absent): the fraction is the mean of the values
 * weighted by it (column-weight D3), and `count` the number of entries. A
 * category without entries is absent, not zero, and so is one whose entries
 * all weigh 0 %.
 *
 * In a category of grades (`gradeCategories`) each entry also carries its
 * typed grade as `typed`, and the fraction is the grade curve of `scale` at
 * the mean of those grades weighted the same way (grade-mean-categories D3).
 * Should an entry there have no typed grade, or no scale be given, the
 * category falls back to the mean of the values, so nothing is dropped.
 *
 * `exams` are the student's exam entries of the same semester, each
 * `{ columnId, typed, weight, exam: { mode, covers } }`, and `used` the
 * categories the course uses. Per used category (D11): with a replacing exam
 * of a weight above 0 covering it, the category is the curve at the mean of
 * those exams' grades and names them as `replacedBy`; otherwise each exam
 * that counts with it is one more entry - its grade in a category of grades,
 * the curve at its grade elsewhere. An exam weighing 0 % counts nowhere.
 */
export function categoryFractions(entries, scale = null, exams = [], used = []) {
  const sums = {};
  const add = (category, value, typed, weight) => {
    const sum = (sums[category] ??= { total: 0, weights: 0, count: 0, grades: 0, gradeWeights: 0, typed: true });
    // As a factor, so that columns at 100 % sum exactly like the plain mean did.
    const w = weight / 100;
    sum.total += w * value;
    sum.weights += w;
    sum.count += 1;
    // In whole percent: a mean of grades that ends in .5 then comes out as exactly that.
    if (Number.isInteger(typed)) {
      sum.grades += weight * typed;
      sum.gradeWeights += weight;
    } else sum.typed = false;
  };
  for (const { category, value, weight, typed } of entries) add(category, value, typed ?? null, weight ?? 100);
  const counting = exams.filter((entry) => (entry.weight ?? 100) > 0 && Number.isInteger(entry.typed));
  const replaced = {};
  for (const category of used) {
    const covering = counting.filter((entry) => entry.exam.covers.includes(category));
    const replacing = covering.filter((entry) => entry.exam.mode === "replaces");
    if (replacing.length > 0) {
      let grades = 0;
      let weights = 0;
      for (const entry of replacing) {
        grades += (entry.weight ?? 100) * entry.typed;
        weights += entry.weight ?? 100;
      }
      replaced[category] = { fraction: gradeFraction(grades / weights, scale), count: replacing.length, replacedBy: replacing.map((entry) => entry.columnId) };
      continue;
    }
    for (const entry of covering) add(category, gradeFraction(entry.typed, scale), entry.typed, entry.weight ?? 100);
  }
  const computed = Object.entries(sums)
    .filter(([category, { weights }]) => weights > 0 && !replaced[category])
    .map(([category, sum]) => {
      const byGrades = scale !== null && gradeCategories.includes(category) && sum.typed && sum.gradeWeights > 0;
      const fraction = byGrades ? gradeFraction(sum.grades / sum.gradeWeights, scale) : sum.total / sum.weights;
      return [category, { fraction, count: sum.count }];
    });
  return { ...Object.fromEntries(computed), ...replaced };
}

/**
 * The mean of the category fractions present, weighted by `weights` (whole
 * percentages per category) scaled to the categories present. Null when no
 * category is present, or when every present category weighs nothing.
 */
export function weightedMean(categories, weights) {
  let weighted = 0;
  let total = 0;
  for (const [category, { fraction }] of Object.entries(categories)) {
    const weight = weights[category] ?? 0;
    weighted += weight * fraction;
    total += weight;
  }
  return total > 0 ? weighted / total : null;
}

/**
 * The proposal for one student's semester: each category's fraction and grade,
 * the weighted mean and its grade. `fraction` and `grade` are null for a
 * student without any entry that counts. An entry without a category (a
 * project's mark) counts nowhere; an exam's entry, which has none either,
 * counts in the used categories it covers (`categoryFractions`).
 */
export function proposal(entries, { semester, year, weights, scale }) {
  const own = entriesOfSemester(entries, semester, year);
  const counted = own.filter((entry) => entry.category);
  const exams = own.filter((entry) => !entry.category && entry.exam);
  const used = Object.keys(weights).filter((category) => weights[category] > 0);
  const fractions = categoryFractions(counted, scale, exams, used);
  const categories = Object.fromEntries(
    Object.entries(fractions).map(([category, value]) => [category, { ...value, grade: gradeFor(value.fraction, scale) }])
  );
  const fraction = weightedMean(fractions, weights);
  return { categories, fraction, grade: fraction === null ? null : gradeFor(fraction, scale) };
}

/**
 * The fraction that stands for `grade` on `scale`: the middle of its range,
 * from its own threshold up to the next better grade's, or up to 100 % for a 1.
 * Computed from the scale as it is now, so it follows a change of the scale.
 * Only an overridden winter semester still counts as this (`year-grade`,
 * grade-mean-categories D6); a typed grade counts as `gradeFraction`.
 */
export function bandMidpoint(grade, scale) {
  const own = scale.find((step) => step.grade === grade);
  const better = scale.find((step) => step.grade === grade - 1);
  if (!own) throw new Error(`The scale has no grade ${grade}.`);
  return (own.minPercent + (better ? better.minPercent : 100)) / 200;
}

/**
 * The year proposal: the winter semester's fraction times `share` (whole
 * percent) plus the summer semester's own fraction times the rest. The winter
 * fraction is its proposal's, or the band midpoint of its override - the
 * caller decides which. A side without a fraction leaves the other; with
 * neither there is no year proposal (null).
 */
export function yearProposal(winterFraction, summerFraction, share, scale) {
  let fraction;
  if (winterFraction === null && summerFraction === null) return null;
  if (winterFraction === null) fraction = summerFraction;
  else if (summerFraction === null) fraction = winterFraction;
  else fraction = (winterFraction * share + summerFraction * (100 - share)) / 100;
  return { fraction, grade: gradeFor(fraction, scale) };
}
