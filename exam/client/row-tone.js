/**
 * The module's shared row colours (`data-tone` on a `<tr>`, styled in
 * `css/exam.css`): good, bad, warn, info, a grade's own tone, or none for neutral. No DOM, so a
 * unit test loads the very file the browser does (`test/exam-row-tone.test.js`).
 */

/**
 * The tone of a row that stands for a grade: one per grade, `grade-1` (light
 * green) to `grade-5` (red), neutral without a grade (grade-colours-five-steps
 * D1). Takes numbers and numeric strings.
 */
export function gradeTone(grade) {
  if (grade === null || grade === undefined || grade === "") return null;
  const value = Number(grade);
  return Number.isInteger(value) && value >= 1 && value <= 5 ? `grade-${value}` : null;
}

/** The tone of each state of a test in the list of tests (`test-timing.js`). */
export const timingTone = Object.freeze({ open: "bad", soon: "warn", later: "info", done: "good" });

/** Sets `data-tone` on an element, or removes it for neutral. The one writer of the attribute. */
export function setTone(element, tone) {
  if (tone) element.dataset.tone = tone;
  else delete element.dataset.tone;
}
