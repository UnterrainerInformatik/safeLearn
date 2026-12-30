/**
 * What the planning pages show of test slides (`slide-tests`, design D7): one
 * icon beside a presentation's kind, its states told apart by shape and by
 * words - a test is required, required but the pool holds no question for it,
 * tested in this course. Shared by the curriculum's page, a lesson plan's page
 * and the teacher's lesson log; a student's pages draw none of it.
 */

import { withTip } from "./competences.js";
import { h, lang, t } from "./frame.js";
import { icon } from "./icons.js";

/** The icon of each state: a list for required, a cross for no questions, a check for tested. */
const icons = Object.freeze({ required: "clipboard-list", error: "clipboard-x", tested: "clipboard-check" });

/** A slide's category of the pool in words, or where it would be. */
export const categoryWords = (slide) => (slide.category ? (slide.category.path[lang] ?? slide.category.path.en).join(" / ") : slide.expectedCategory);

/**
 * The state of `slide` - an item of a curriculum, an entry of a lesson plan,
 * or a brick's `slide` of a lesson log: `tested` once the course has a test of
 * it, `error` for a test slide without a question set, `required` for any
 * other test slide, null for a presentation that requires none. A lesson log
 * says by `error` whether the missing questions count there (D6).
 */
export function slideState(slide) {
  if (!slide) return null;
  if (slide.test) return "tested";
  if (!slide.testRequired) return null;
  return (slide.error ?? slide.questions === 0) ? "error" : "required";
}

/** The words of a state, and what more there is to say of it. */
export function slideWords(slide, state = slideState(slide)) {
  if (state === "tested") return { words: t("exam.slides.tested"), more: t("exam.slides.testedBy", { name: slide.test.name }) };
  if (state === "error") return { words: t("exam.slides.noQuestions"), more: slide.category ? t("exam.slides.categoryEmpty", { category: categoryWords(slide) }) : t("exam.slides.categoryMissing", { category: categoryWords(slide) }) };
  if (state === "required") return { words: t("exam.slides.required"), more: slide.questions > 0 ? t("exam.slides.questionsFrom", { count: slide.questions, category: categoryWords(slide) }) : null };
  return { words: null, more: null };
}

/**
 * The mark of a slide, or null for a presentation without a state: its icon
 * with its words - beside it where the brick has the room (`words`), else for
 * assistive technology and in the description on mouse-over, focus and tap.
 */
export function slideMark(slide, { words: shown = false } = {}) {
  const state = slideState(slide);
  if (!state) return null;
  const { words, more } = slideWords(slide, state);
  const mark = h(
    "span",
    { class: `sl-exam-slide-mark${shown ? " has-words" : ""}`, "data-slide": state, role: shown ? null : "img", "aria-label": shown ? null : [words, more].filter(Boolean).join(". ") },
    icon(icons[state]),
    shown ? h("span", { class: "sl-exam-slide-words" }, words) : null
  );
  return withTip(mark, () => [h("strong", {}, words), more ? h("p", {}, more) : null]);
}
