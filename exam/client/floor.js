/**
 * The page Coverage of a study programme (`legal-competence-floor`, German
 * Abdeckung): what is below the floor "at least one competence per legal
 * competence" over all subjects of the programme, and the line that counts
 * it on the curriculum's first page and in a subject's sheet on the board.
 *
 * The page is a list, not a grid: one section per subject with the subject's
 * tile as on the board; in it the lines a class follows, the default line
 * first, then the classes planned for themselves, and folded at the end the
 * lines no class follows, so that drafts do not drown what is taught. Each
 * entry says in words that nothing is below the floor, or lists its legal
 * competences under the two findings, named apart: without a competence, and
 * with competences none of which a block in use covers.
 *
 * Between the summary and the subjects stands the section "Classes this
 * school year" (`coverage-forecast`): per class and subject which legal
 * competences are not taught any more, drawn by `coverage-forecast.js`. It
 * counts apart: the floor is about the plan, the forecast about the classes.
 *
 * A subject with more than one regulation (`regulations`) tells each apart,
 * the newest first, with its own count, its lines and its classes.
 *
 * The page reads and changes nothing. A line leads to the curriculum's first
 * page with that line chosen, a class to its board with the subject chosen,
 * and a legal competence to where it is opened there.
 */

import { barQuery } from "./bar.js";
import { outlookOf } from "./coverage-forecast.js";
import { defineExamElement, examApi, ExamElement, h, t } from "./frame.js";
import { icon } from "./icons.js";
import { rangeName, regulationsHref } from "./regulations.js";

/** An address with `query` and what the bar has chosen. */
function withBar(path, query = {}) {
  const all = new URLSearchParams(query);
  for (const [key, value] of new URLSearchParams(barQuery().slice(1))) if (!all.has(key)) all.set(key, value);
  const text = all.toString();
  return `${path}${text ? `?${text}` : ""}`;
}

/** The page Coverage of programme `programmeId`, keeping the bar's choice. */
export const coverageHref = (programmeId) => withBar(`/exam/programmes/${programmeId}/coverage`);

/** Whether an entry holds a finding. */
const below = (entry) => entry.withoutCompetence.length + entry.notCarried.length > 0;

/**
 * The two counts in words: "1 legal competence without a competence · 1
 * without a block in use", each part left out at zero; null with both at
 * zero. `counts` is `{ withoutCompetence, notCarried }`, two numbers.
 */
export function floorWords(counts) {
  const { withoutCompetence: without, notCarried } = counts;
  const parts = [
    without > 0 ? t("exam.floor.countWithout", { count: without }) : null,
    // The second part names what is counted when it stands alone.
    notCarried > 0 ? (without > 0 ? t("exam.floor.countNotCarried", { count: notCarried }) : t("exam.floor.countNotCarriedAlone", { count: notCarried })) : null,
  ].filter(Boolean);
  return parts.length === 0 ? null : parts.join(" · ");
}

/**
 * The line that counts what is below the floor, for the band of the
 * curriculum's first page and a subject's sheet on the board: a sign, the two
 * counts in words and the ways to Coverage of `programmes` (`[{ id, name }]`),
 * named by the programme where there are several. Null without `counts` (no
 * line, the school's standard) and with nothing below the floor.
 */
export function floorCountLine(counts, programmes = []) {
  const words = counts ? floorWords(counts) : null;
  if (words === null) return null;
  const links = programmes.map((programme) => [" ", h("a", { href: coverageHref(programme.id), "data-coverage": String(programme.id) }, programmes.length > 1 ? t("exam.floor.toCoverageOf", { name: programme.name }) : t("exam.floor.toCoverage"))]);
  return h("p", { class: "sl-exam-floor-count", "data-without": String(counts.withoutCompetence), "data-not-carried": String(counts.notCarried) }, icon("triangle-alert"), " ", h("span", { class: "sl-exam-floor-count-words" }, words), links);
}

class CoverageView extends ExamElement {
  async load() {
    return examApi(`/programmes/${encodeURIComponent(this.params.programme)}/coverage`);
  }

  render(data) {
    this.data = data;
    const programmes = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "programme", onChange: (event) => (location.href = coverageHref(event.target.value)) },
      data.programmes.map((programme) => h("option", { value: String(programme.id), selected: programme.id === data.programme.id }, programme.name))
    );
    const tools = h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools sl-exam-floor-tools" },
      h("label", { class: "sl-exam-board-tool" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.programme")), programmes),
      h("a", { class: "sl-exam-floor-to-board", href: withBar(`/exam/programmes/${data.programme.id}`) }, t("exam.floor.toBoard", { name: data.programme.name })),
      h("a", { class: "sl-exam-floor-to-board", "data-to-regulations": "", href: regulationsHref(data.programme.id) }, t("exam.pages.regulations"))
    );
    const body = h(
      "div",
      { class: "sl-exam-floor-body" },
      h("p", { class: "sl-exam-floor-what" }, t("exam.floor.what")),
      this.summary(),
      this.classes(),
      data.subjects.length === 0 ? h("p", { class: "sl-exam-empty" }, t("exam.floor.noSubjects")) : data.subjects.map((subject) => this.subject(subject))
    );
    return h("div", { class: "sl-exam sl-exam-floor sl-exam-board-page" }, tools, body);
  }

  /** The first statement: how many subjects, lines and classes are below the floor, the lines no class follows apart, or that nothing is. */
  summary() {
    const { subjects, lines, classes, unfollowedLines } = this.data.summary;
    const taught = subjects + lines + classes > 0;
    const parts = [subjects > 0 ? t("exam.floor.summarySubjects", { count: subjects }) : null, lines > 0 ? t("exam.floor.summaryLines", { count: lines }) : null, classes > 0 ? t("exam.floor.summaryClasses", { count: classes }) : null].filter(Boolean);
    const first = taught ? t("exam.floor.summaryBelow", { parts: parts.join(" · ") }) : unfollowedLines > 0 ? t("exam.floor.summaryNoneTaught") : t("exam.floor.summaryNone");
    return h(
      "p",
      { class: `sl-exam-floor-summary${taught ? " is-below" : ""}`, "data-subjects": String(subjects), "data-lines": String(lines), "data-classes": String(classes), "data-unfollowed": String(unfollowedLines) },
      icon(taught ? "triangle-alert" : "circle-check"),
      " ",
      h("strong", {}, first),
      unfollowedLines > 0 ? [" ", h("span", { class: "sl-exam-floor-summary-apart" }, t("exam.floor.summaryUnfollowed", { count: unfollowedLines }))] : null
    );
  }

  /** The classes of this school year the session sees (`coverage-forecast`): what falls out and how many courses have no forecast, then a section per class. */
  classes() {
    const { classes, summary } = this.data.forecast;
    const headingId = "sl-exam-outlook-classes";
    const falls = summary.classes > 0;
    const first = falls ? t("exam.outlook.summaryClasses", { count: summary.classes }) : summary.courses > 0 ? t("exam.outlook.summaryNoneKnown") : t("exam.outlook.summaryNone");
    return h(
      "section",
      { class: "sl-exam-outlook", "aria-labelledby": headingId },
      h("h2", { class: "sl-exam-outlook-head", id: headingId }, t("exam.outlook.heading")),
      h("p", { class: "sl-exam-floor-what" }, t("exam.outlook.what")),
      classes.length === 0
        ? h("p", { class: "sl-exam-empty" }, t("exam.outlook.noClasses"))
        : [
            h(
              "p",
              { class: `sl-exam-floor-summary sl-exam-outlook-summary${falls ? " is-below" : ""}`, "data-classes": String(summary.classes), "data-courses": String(summary.courses) },
              icon(falls ? "triangle-alert" : "circle-check"),
              " ",
              h("strong", {}, first),
              summary.courses > 0 ? [" ", h("span", { class: "sl-exam-floor-summary-apart" }, t("exam.outlook.summaryCourses", { count: summary.courses }))] : null
            ),
            classes.map((klass) => this.outlookClass(klass)),
          ]
    );
  }

  /** One class: its subjects with a forecast, or in one line that there is none. */
  outlookClass(klass) {
    const name = klass.name.toUpperCase();
    if (klass.subjects.length === 0) return h("p", { class: "sl-exam-outlook-class is-nothing", "data-class": String(klass.classId) }, h("b", {}, name), ": ", h("span", { class: "sl-exam-quiet" }, t("exam.outlook.nothing")));
    return h(
      "section",
      { class: "sl-exam-outlook-class", "data-class": String(klass.classId), "aria-label": name },
      h("h3", {}, name),
      klass.subjects.map((subject) => {
        const href = (legalId = null) => withBar(`/exam/classes/${klass.classId}/curriculum`, { subject: String(subject.curriculumId), ...(legalId === null ? {} : { legal: String(legalId) }) });
        const tile = h("span", { class: "sl-exam-board-tile", "data-family": subject.family ?? "none" }, subject.name);
        const open = (legal, content) => (subject.onBoard ? h("a", { href: href(legal.id) }, content) : h("span", {}, content));
        return h(
          "div",
          { class: "sl-exam-outlook-subject", "data-subject": String(subject.curriculumId), "data-falls": String(subject.counts.notTaught) },
          h(
            "div",
            { class: "sl-exam-outlook-subject-head" },
            // A curriculum the programme does not name stands on no board.
            h("h4", {}, subject.onBoard ? h("a", { class: "sl-exam-outlook-to-board", href: href(), title: t("exam.outlook.openBoard", { subject: subject.name, name }) }, tile) : tile),
            subject.courses.map((course) => h("a", { class: "sl-exam-outlook-to-log", href: withBar(`/exam/courses/${course.id}/plan`), "aria-label": `${t("exam.outlook.lessonLogOf", { subject: course.subject })}, ${name}` }, subject.courses.length > 1 ? t("exam.outlook.lessonLogOf", { subject: course.subject }) : t("exam.outlook.lessonLog")))
          ),
          h("div", { class: "sl-exam-outlook-body" }, outlookOf(subject, { open }))
        );
      })
    );
  }

  subject(subject) {
    const regulations = subject.regulations ?? [];
    const several = regulations.length > 1;
    const headingId = `sl-exam-floor-subject-${subject.curriculumId}`;
    const head = h(
      "h2",
      { class: "sl-exam-floor-subject-head", id: headingId },
      h("span", { class: "sl-exam-board-tile", "data-family": subject.family ?? "none" }, subject.name),
      subject.fullName ? h("span", { class: "sl-exam-floor-subject-name" }, subject.fullName) : null,
      several ? null : h("span", { class: "sl-exam-floor-subject-count" }, t("exam.legalCompetences.count", { count: subject.legalCompetences }))
    );
    const content = several ? regulations.map((regulation) => this.regulation(subject, regulation)) : this.layers(subject, { legalCompetences: subject.legalCompetences, lines: subject.lines, classes: subject.classes, noLine: t("exam.floor.noLine") });
    return h("section", { class: "sl-exam-floor-subject", "data-subject": String(subject.curriculumId), "aria-labelledby": headingId }, head, content);
  }

  /** One regulation of a subject with several: named by its starting years, with what it holds. */
  regulation(subject, regulation) {
    const of = (list) => list.filter((each) => each.regulationId === regulation.id);
    return h(
      "div",
      { class: "sl-exam-floor-regulation", "data-regulation": String(regulation.id) },
      h("h3", { class: "sl-exam-floor-regulation-head" }, rangeName(regulation), " ", h("span", { class: "sl-exam-floor-subject-count" }, t("exam.legalCompetences.count", { count: regulation.legalCompetences }))),
      this.layers(subject, { legalCompetences: regulation.legalCompetences, lines: of(subject.lines), classes: of(subject.classes), noLine: t("exam.floor.noLineRegulation"), heading: "h4" })
    );
  }

  /** The lines and the classes planned for themselves, of a subject or of one of its regulations; in words that there is no line or nothing to check. */
  layers(subject, { legalCompetences, lines, classes, noLine, heading = "h3" }) {
    const followed = lines.filter((line) => line.followed);
    const unfollowed = lines.filter((line) => !line.followed);
    if (legalCompetences === 0) return h("p", { class: "sl-exam-quiet", "data-state": "no-legal" }, t("exam.floor.noLegal"));
    const own = classes.length > 0 ? [h(heading, { class: "sl-exam-floor-group" }, t("exam.floor.ownHeading")), h("ul", { class: "sl-exam-floor-entries", "data-group": "own" }, classes.map((klass) => this.klass(subject, klass)))] : null;
    // A regulation whose lines are gone may still hold a class's copy; a subject without any line tells no finding.
    if (lines.length === 0) return [h("p", { class: "sl-exam-quiet", "data-state": "no-line" }, noLine), heading === "h4" ? own : null];
    return [
      h(heading, { class: "sl-exam-floor-group" }, t("exam.floor.followedHeading")),
      followed.length === 0 ? h("p", { class: "sl-exam-quiet", "data-state": "no-followed" }, t("exam.floor.noFollowed")) : h("ul", { class: "sl-exam-floor-entries", "data-group": "followed" }, followed.map((line) => this.line(subject, line))),
      own,
      unfollowed.length > 0 ? this.unfollowed(subject, unfollowed) : null,
    ];
  }

  /** The lines no class follows, folded: the summary says how many there are and how many of them are below the floor. */
  unfollowed(subject, lines) {
    const count = lines.filter(below).length;
    return h(
      "details",
      { class: "sl-exam-floor-unfollowed", "data-group": "unfollowed" },
      h("summary", {}, h("span", { class: "sl-exam-floor-unfollowed-name" }, t("exam.floor.unfollowed", { count: lines.length })), " · ", count > 0 ? t("exam.floor.unfollowedBelow", { count }) : t("exam.floor.unfollowedMet")),
      h("ul", { class: "sl-exam-floor-entries" }, lines.map((line) => this.line(subject, line)))
    );
  }

  line(subject, line) {
    const href = (legalId = null) => withBar(`/exam/curricula/${subject.curriculumId}`, { line: String(line.id), ...(legalId === null ? {} : { legal: String(legalId) }) });
    const owners = line.owners.length > 0 ? line.owners.map((owner) => owner.name).join(", ") : t("exam.lines.noOwners");
    const facts = [
      t("exam.floor.ownersOf", { owners }),
      line.classes.length > 0 ? t("exam.floor.classesOf", { classes: line.classes.map((klass) => klass.name.toUpperCase()).join(", ") }) : line.followed ? t("exam.floor.classesHidden") : null,
    ].filter(Boolean);
    return h(
      "li",
      { class: "sl-exam-floor-entry", "data-line": String(line.id), "data-below": String(below(line)) },
      h(
        "div",
        { class: "sl-exam-floor-entry-head" },
        h("a", { class: "sl-exam-floor-entry-name", href: href(), title: t("exam.floor.openLine", { name: line.name, subject: subject.name }) }, line.name),
        line.default ? h("span", { class: "sl-exam-floor-tag" }, t("exam.floor.defaultTag")) : null,
        h("span", { class: "sl-exam-floor-entry-facts" }, facts.join(" · "))
      ),
      this.findings(line, href)
    );
  }

  klass(subject, klass) {
    const href = (legalId = null) => withBar(`/exam/classes/${klass.classId}/curriculum`, { subject: String(subject.curriculumId), ...(legalId === null ? {} : { legal: String(legalId) }) });
    const name = klass.name.toUpperCase();
    return h(
      "li",
      { class: "sl-exam-floor-entry", "data-class": String(klass.classId), "data-below": String(below(klass)) },
      h(
        "div",
        { class: "sl-exam-floor-entry-head" },
        h("a", { class: "sl-exam-floor-entry-name", href: href(), title: t("exam.floor.openClass", { name, subject: subject.name }) }, name),
        h("span", { class: "sl-exam-floor-entry-facts" }, klass.copiedFrom ? t("exam.floor.copiedFrom", { line: klass.copiedFrom.name }) : t("exam.floor.copiedFromNothing"))
      ),
      this.findings(klass, href)
    );
  }

  /** What an entry holds below the floor, the two findings apart, or in words that it holds nothing. */
  findings(entry, href) {
    if (!below(entry)) return h("p", { class: "sl-exam-floor-met" }, icon("circle-check"), " ", t("exam.floor.met"));
    const legal = (each) => [
      h("a", { href: href(each.id), "data-legal": String(each.id) }, h("span", { class: "sl-exam-floor-number" }, each.number), " ", each.name),
      each.outside ? [" ", h("span", { class: "sl-exam-floor-outside" }, `(${t("exam.floor.outside", { grade: each.grade })})`)] : null,
    ];
    const blocksOf = (blocks) => blocks.map((block) => (block.reason === "left" ? t("exam.floor.blockLeft", { title: block.title }) : t("exam.floor.blockNotTaken", { title: block.title }))).join(", ");
    const finding = (kind, title, hint, items) =>
      h("div", { class: "sl-exam-floor-finding", "data-finding": kind }, h("h4", {}, icon("triangle-alert"), " ", title), hint ? h("p", { class: "sl-exam-quiet" }, hint) : null, h("ul", { class: "sl-exam-floor-legal" }, items));
    return [
      entry.withoutCompetence.length > 0
        ? finding(
            "without",
            t("exam.floor.without", { count: entry.withoutCompetence.length }),
            null,
            entry.withoutCompetence.map((each) => h("li", {}, legal(each)))
          )
        : null,
      entry.notCarried.length > 0
        ? finding(
            "not-carried",
            t("exam.floor.notCarried", { count: entry.notCarried.length }),
            t("exam.floor.notCarriedHint"),
            entry.notCarried.map((each) =>
              h(
                "li",
                {},
                legal(each),
                h(
                  "ul",
                  { class: "sl-exam-floor-competences" },
                  each.competences.map((competence) =>
                    h(
                      "li",
                      { "data-competence": String(competence.id) },
                      h("span", { class: "sl-exam-floor-number" }, competence.label),
                      " ",
                      competence.name,
                      ": ",
                      h("span", { class: "sl-exam-floor-why" }, competence.blocks.length === 0 ? t("exam.floor.noBlock") : t("exam.floor.coveredBy", { blocks: blocksOf(competence.blocks) }))
                    )
                  )
                )
              )
            )
          )
        : null,
    ];
  }
}

defineExamElement("coverage", CoverageView);
