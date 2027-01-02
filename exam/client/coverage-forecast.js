/**
 * How the coverage forecast (`coverage-forecast`, German Prognose) is told on
 * the pages: one drawing of one subject of a class, for the section of the
 * classes on the page Coverage, for the subject's sheet on a class's board
 * and for the notice in the lesson log, so that the three tell the same.
 *
 * Only what is not taught any more carries the warning sign and stands open,
 * with every reason; the numbers of the covered and the still to assess are
 * one line that unfolds, and so are those open without a forecast and those
 * open from earlier years. The data is what `exam/coverage-forecast.js`
 * answers per subject.
 */

import { h, t } from "./frame.js";
import { icon } from "./icons.js";

const termOf = (semester) => (semester === 1 ? t("exam.board.ws") : t("exam.board.ss"));

/** Why nothing of a block is taught any more, in words. */
function reasonWords({ reason, semesters = [] }) {
  if (reason === "noRoom") return t("exam.outlook.noRoom", { semesters: semesters.map(termOf).join(" + ") });
  if (reason === "over") return t("exam.outlook.over");
  return reason === "notDone" ? t("exam.outlook.notDone") : t("exam.outlook.notPlanned");
}

/** "1 legal competence is not taught any more this year", as the notice and the lists name it. */
export const fallsOutWords = (count) => t("exam.outlook.notTaught", { count });

/** A legal competence's name as words alone, where nothing opens it. */
const plain = (legal, content) => h("span", {}, content);

/** Number and name of a legal competence, opened as `open(legal, content)` draws it: a link, a button, or the words alone. */
const named = (legal, open) => open(legal, [h("span", { class: "sl-exam-floor-number" }, legal.number), " ", legal.name]);

/**
 * The legal competences of `subject` that are not taught any more, each with
 * its blocks and their reasons and the blocks of later grades that cover it
 * too. Null without one. `title: false` leaves the heading line to the caller.
 */
export function fallingOut(subject, { open = plain, title = true } = {}) {
  const legal = subject.legal.filter((each) => each.state === "notTaught");
  if (legal.length === 0) return null;
  return h(
    "div",
    { class: "sl-exam-outlook-falls", "data-state": "notTaught" },
    title ? h("p", { class: "sl-exam-outlook-falls-title" }, icon("triangle-alert"), " ", h("strong", {}, fallsOutWords(legal.length))) : null,
    h(
      "ul",
      { class: "sl-exam-outlook-legal", "aria-label": fallsOutWords(legal.length) },
      legal.map((each) =>
        h(
          "li",
          { "data-legal": String(each.id) },
          named(each, open),
          h(
            "ul",
            { class: "sl-exam-outlook-why" },
            each.blocks.map((block) => h("li", { "data-block": String(block.id), "data-reason": block.reason }, h("span", { class: "sl-exam-outlook-block" }, block.title), ": ", reasonWords(block))),
            each.later.length > 0 ? h("li", { "data-later": "" }, t("exam.outlook.later", { blocks: each.later.map((block) => `${block.title} (${block.grade} ${termOf(block.semester)})`).join(", ") })) : null
          )
        )
      )
    )
  );
}

/** What the courses of `subject` have left: one course alone in a sentence, several each with its name; without a lesson plan it says that nothing is forecast. */
function courseLines(subject) {
  const several = subject.courses.length > 1;
  return subject.courses.map((course) => {
    const left = course.lessonsLeft === null ? null : t("exam.outlook.lessonsLeft", { count: course.lessonsLeft });
    const words = course.lessonsLeft === null ? t("exam.outlook.noPeriods") : course.lessonPlan === null ? `${t("exam.outlook.noLessonPlan")} ${left}` : left;
    return h("p", { class: "sl-exam-outlook-course", "data-course": String(course.id), "data-blind": String(course.lessonPlan === null || course.lessonsLeft === null) }, several ? [h("b", {}, course.subject), ": "] : null, words);
  });
}

/**
 * The whole forecast of `subject`: what falls out, the one line of the
 * covered and the still to assess, what is open without a forecast, what is
 * open from earlier years, and the lessons left. `open` draws a legal
 * competence's name; `unfolded` is a set of the lists unfolded, kept by the
 * caller over its own redraws.
 */
export function outlookOf(subject, { open = plain, unfolded = new Set() } = {}) {
  const { counts } = subject;
  const inState = (...states) => subject.legal.filter((legal) => states.includes(legal.state));
  const fold = (key, summary, items) =>
    h(
      "details",
      { class: "sl-exam-outlook-fold", "data-state": key, open: unfolded.has(key), onToggle: (event) => (event.currentTarget.open ? unfolded.add(key) : unfolded.delete(key)) },
      h("summary", {}, summary),
      h("ul", { class: "sl-exam-outlook-legal" }, items)
    );
  const item = (legal, ...more) => h("li", { "data-legal": String(legal.id) }, named(legal, open), more);
  const missing = (legal) => (legal.notAssessed.length > 0 ? h("div", { class: "sl-exam-outlook-open" }, t("exam.outlook.notAssessed", { labels: legal.notAssessed.map((competence) => `${competence.label} ${competence.name}`).join(", ") })) : null);
  const standing = [counts.covered > 0 || counts.toAssess > 0 ? t("exam.outlook.covered", { count: counts.covered }) : null, counts.covered > 0 || counts.toAssess > 0 ? t("exam.outlook.toAssess", { count: counts.toAssess }) : null].filter(Boolean).join(" · ");
  // Named on demand: what is still to assess first, then the covered ones of which a competence is open.
  const going = [...inState("toAssess"), ...inState("covered").filter((legal) => legal.notAssessed.length > 0)];
  const tag = (legal) => h("span", { class: "sl-exam-outlook-tag" }, legal.state === "covered" ? t("exam.outlook.stateCovered") : t("exam.outlook.stateToAssess"));
  return [
    fallingOut(subject, { open }),
    standing === "" ? null : going.length === 0 ? h("p", { class: "sl-exam-outlook-standing", "data-state": "going" }, standing) : fold("going", standing, going.map((legal) => item(legal, " ", tag(legal), missing(legal)))),
    counts.noForecast > 0 ? fold("noForecast", t("exam.outlook.open", { count: counts.noForecast }), inState("noForecast").map((legal) => item(legal))) : null,
    courseLines(subject),
    counts.earlier > 0 ? fold("earlier", t("exam.outlook.earlier", { count: counts.earlier }), subject.earlier.map((legal) => item(legal, " ", h("span", { class: "sl-exam-outlook-tag" }, legal.taught ? t("exam.outlook.earlierTaught", { year: legal.year }) : t("exam.outlook.earlierNotTaught", { year: legal.year }))))) : null,
    subject.unknownGrades.length > 0 ? h("p", { class: "sl-exam-outlook-unknown" }, t("exam.outlook.unknown", { grades: subject.unknownGrades.join(", "), count: subject.unknownGrades.length })) : null,
  ];
}
