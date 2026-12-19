/**
 * The arithmetic of moving a lesson plan (`lesson-plan`, curriculum-and-lesson-plan
 * design D4), pure: no database, no dates read from the clock. `exam/plan.js`
 * builds the sequences from the stored plan and applies the answer in one
 * transaction.
 *
 * A slot is a dated lesson that takes place. A sequence is the slots of one
 * column in order of date, or of all columns in order of date and period. The
 * content of a slot is the list of the ids of its entries that are not held,
 * in their order (held-entries D2): held entries never reach this file, and
 * `exam/plan.js` writes them back first in each lesson it changes. Every
 * function answers the new contents, index for index, and none ever drops or
 * doubles an id.
 */

import { InvalidInputError } from "./classes.js";

const copy = (contents) => contents.map((content) => [...content]);

/**
 * The content of `from` goes to `to`; every slot between takes the content
 * of its neighbour on the side of `to`. Nothing is merged.
 */
export function rotate(contents, from, to) {
  const next = copy(contents);
  if (from === to) return next;
  if (from < to) {
    for (let index = from; index < to; index++) next[index] = [...contents[index + 1]];
  } else {
    for (let index = to + 1; index <= from; index++) next[index] = [...contents[index - 1]];
  }
  next[to] = [...contents[from]];
  return next;
}

/**
 * Pushes from `from` on by one slot: its content goes to the next, that one's
 * to the one after it, and so on; `from` is empty afterwards, and the last
 * slot keeps its own content after what arrives. Refused when nothing follows.
 */
export function push(contents, from) {
  if (from >= contents.length - 1) throw new InvalidInputError("exam.errors.plan.noNextLesson");
  const next = copy(contents);
  next[from] = [];
  for (let index = from + 1; index < contents.length; index++) next[index] = [...contents[index - 1]];
  next[contents.length - 1] = [...contents[contents.length - 2], ...contents[contents.length - 1]];
  return next;
}

/**
 * Pulls back into `from`, whose content has to be empty (it may still hold
 * held entries, which are not content): each slot from it on takes
 * the next one's content, and the last is empty afterwards.
 */
export function pull(contents, from) {
  if (contents[from].length > 0) throw new InvalidInputError("exam.errors.plan.pullIntoFilled");
  const next = copy(contents);
  for (let index = from; index < contents.length - 1; index++) next[index] = [...contents[index + 1]];
  next[contents.length - 1] = [];
  return next;
}

/** The indices whose content differs between two lists of contents. */
export function changedIndices(before, after) {
  return before.map((content, index) => (content.join(",") === after[index].join(",") ? -1 : index)).filter((index) => index >= 0);
}
