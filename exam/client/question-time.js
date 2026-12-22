/**
 * How long an online test's questions take (assessments-from-planning D5,
 * D12): 1.5 minutes each, one rule for the server's readiness and the
 * duration a page proposes. No DOM: the server imports it too.
 */

/** The minutes one question is given. */
export const minutesPerQuestion = 1.5;

/** The whole minutes `questions` questions take, rounded up; at least 1. */
export function minutesFor(questions) {
  return Math.max(1, Math.ceil(questions * minutesPerQuestion));
}
