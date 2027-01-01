/**
 * The elements of the gradebook (`gradebook`, `gradebook-sheet`, `year-grade`):
 *
 * - `gradebook`: a course's sheet for one semester - one column per
 *   assessment, one row per student, every field saved as it changes
 *   (teachers; a page and an embed)
 * - `gradebook-student`: one student's record in a course - the override,
 *   private note and feedback per semester, and their results by column,
 *   read-only (teachers)
 * - `scale`: the grading scale (teachers)
 * - `results`: a student's own results (everyone; a page and an embed)
 *
 * Every grade shown is computed on the server; these elements only draw what
 * the API answers.
 */

import { parseNumber as parseTyped } from "../../i18n/format.js";
import { viennaLocal } from "./periods.js";
import { gradeTone, setTone } from "./row-tone.js";
import { evaluationButton } from "./evaluation.js";
import { act, candidateNote, directoryNotice, displayClass, displayPerson, messageLine, personLabel, personName } from "./classes.js";
import { releaseAllButton, releaseLine } from "./release.js";
import { projectStateShort } from "./tests.js";
import { assignmentOption, assignmentPanel, courseSubmission, deleteNote, windowDatesLine } from "./submission.js";
import { pickHandout } from "./handout-picker.js";
import { eventMark } from "./calendar-names.js";
import { withEvents } from "./event-marks.js";
import { assessedIds, competenceBoxes, missingMark, namesOf, notAssessedLine, recordSection, withLegal } from "./competences.js";
import { deadlineHint, deadlineText } from "./deadline-hint.js";
import { button, confirmButton, dangerButton, defineExamElement, ExamElement, examApi, focusField, formField, format, h, helpSection, helpToggle, linkButton, markRows, openDialog, pageHelp, popover, readOnlyFor, saveOnChange, saveStatus, stickyColumns, t } from "./frame.js";
import { icon } from "./icons.js";

const categories = ["onlineTests", "manualTests", "shortTests", "presentations", "projects", "participation", "homework"];

/** The categories by name, in the reader's language. */
const categoryLabels = {
  onlineTests: t("exam.categories.onlineTests"),
  manualTests: t("exam.categories.manualTests"),
  shortTests: t("exam.categories.shortTests"),
  presentations: t("exam.categories.presentations"),
  projects: t("exam.categories.projects"),
  participation: t("exam.categories.participation"),
  homework: t("exam.categories.homework"),
};

/**
 * The kind a category's `+` adds a column of; in projects, a project. Online
 * tests have no `+`: their columns are the tests.
 */
/** The categories whose columns have an evaluation (`test-evaluation`). */
const evaluatedCategories = ["onlineTests", "manualTests", "shortTests"];

const addableKinds = { manualTests: "test", shortTests: "shorttest", presentations: "presentation", projects: "project", participation: "plusminus", homework: "homework" };

/**
 * The kinds of exam (grade-mean-categories D9, D12; curriculum-competences D5): they belong to no
 * category and stand in a group of their own, `exams`, after the last one.
 */
const examKinds = ["determinationexam", "requestexam", "teacherexam"];
const examKindLabels = {
  determinationexam: t("exam.gradebook.examKinds.determinationexam"),
  requestexam: t("exam.gradebook.examKinds.requestexam"),
  teacherexam: t("exam.gradebook.examKinds.teacherexam"),
};

/** The two ways an exam counts in the categories it covers. */
const examModes = ["counts", "replaces"];
const examModeLabels = { counts: t("exam.gradebook.examModes.counts"), replaces: t("exam.gradebook.examModes.replaces") };

/** True for an exam's column or entry. */
function isExam(column) {
  return examKinds.includes(column.kind);
}

/** "Replaces: Manual tests, Short tests": a mode and the categories of `covered` the course uses. */
function reachText(mode, covered, used) {
  return t("exam.gradebook.examReach", { mode: examModeLabels[mode], categories: used.filter((category) => covered.includes(category)).map((category) => categoryLabels[category]).join(", ") });
}

/** The mark of a column switched to its typed values, for its header (grade-mean-categories D8). */
function typedMark() {
  const text = t("exam.gradebook.typedMark");
  return h("span", { class: "sl-exam-typed-mark", title: text, role: "img", "aria-label": text }, icon("eye"));
}

/** True for a column whose fields take `+` or `−`: a project's marks. */
function isMark(column) {
  return column.kind === "projectmark";
}

/** True for a column whose fields take a grade from 1 to 5: participation, a presentation, a project's end grade or an exam. */
function isGraded(column) {
  return column.kind === "plusminus" || column.kind === "presentation" || column.kind === "project" || isExam(column);
}

/**
 * True for a column a teacher types points or percent into - a manual test, a
 * short test or a homework, with or without a maximum, neither on paper nor
 * computed: the sheet shows its result as the grade, the typed value's field
 * only in the marked row (gradebook-points-column-grade D1,
 * grade-mean-categories D7). The name keeps its `points`.
 */
function isPointsTest(column) {
  return (column.kind === "test" || column.kind === "shorttest" || column.kind === "homework") && !column.paper && !column.readOnly;
}

/** True for a participation column, whose grade fields also take the shortcuts `+`, `o` and `-`. */
function isParticipation(column) {
  return column.kind === "plusminus";
}

/** The keys a participation field takes as a shortcut, and what the field shows until the grade is saved. */
const participationShortcuts = { "+": "+", o: "o", O: "o", "-": "−", "−": "−" };

const semesterLabels = { ws: t("exam.gradebook.semester.ws"), ss: t("exam.gradebook.semester.ss") };

/** The due date of a homework handed out on `visibleFrom` that follows it: 7 days later (homework-from-lesson-plan D5), null without a day. */
function followingDue(visibleFrom) {
  if (!visibleFrom) return null;
  const day = new Date(`${visibleFrom}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 7);
  return day.toISOString().slice(0, 10);
}

/** A date as the reader writes it, or nothing. */
function displayDate(iso) {
  return iso ? format.date(iso) : "";
}

/** A fraction as a percentage for reading: 0.815 → "81,5 %" / "81.5%". */
function percent(fraction) {
  return format.percent(fraction, 1);
}

/** A number as a field shows it, in the reader's format: `17.5` → "17,5" / "17.5". */
function numberText(value) {
  return format.number(value, 2);
}

/** A typed number, with either separator: "17,5" → 17.5; NaN for anything else, a negative one included. */
function parseNumber(text) {
  const value = parseTyped(text);
  return value === null || value < 0 ? Number.NaN : value;
}

/**
 * A result as it was entered: "17/24", "75 %", "+", "−" or "grade 2"; a dash
 * for a cell holding only a note. A result raised by its group's factor A:B
 * says so: "18/24 · ×1,20 (group B) → 90 %" (offline-test-group-factor D6).
 */
function entryResult(entry) {
  if (entry.value === null) return "–";
  if (isMark(entry)) return entry.value === 1 ? "+" : "−";
  if (isGraded(entry)) return t("exam.gradebook.gradeValue", { grade: entry.grade });
  const entered = entry.maxPoints !== null ? `${format.number(entry.points)}/${format.number(entry.maxPoints)}` : percent(entry.enteredValue ?? entry.value);
  if (!(entry.factor > 1)) return entered;
  return t("exam.gradebook.raisedResult", { entered, factor: format.fixed(entry.factor), group: entry.group, counted: percent(entry.value) });
}

/** A factor A:B as the dialog and the header's tooltip show it: "A 1,00 : B 1,20". */
function ratioText({ a, b }) {
  return t("exam.gradebook.groupFactorRatio", { a: format.fixed(a), b: format.fixed(b) });
}

/** True for an offline test's column whose factor A:B counts and is not 1:1. */
function hasGroupFactor(column) {
  return Boolean(column.twoHandouts && column.groupFactor && (column.groupFactor.a > 1 || column.groupFactor.b > 1));
}

/** The slider's position for a factor A:B: 0 in the middle, a step of 0.05 each, negative towards A. */
function sliderPosition({ a, b }) {
  return Math.round((b - a) * 20);
}

/** The factor A:B of a slider position. */
function factorAt(position) {
  const raise = Math.round(Math.abs(position) * 5) / 100;
  return position < 0 ? { a: 1 + raise, b: 1 } : { a: 1, b: 1 + raise };
}

/**
 * A category's value for a table cell: "81,5 % · 2", or a dash without
 * entries. A category an exam replaces for the student names the exam, by
 * `names` from column id to name (grade-mean-categories D11).
 */
function categoryCell(category, names = new Map()) {
  if (!category) return h("td", { class: "sl-exam-quiet" }, "–");
  const exams = (category.replacedBy ?? []).map((id) => names.get(id)).filter(Boolean);
  return h(
    "td",
    { title: t("exam.gradebook.entries", { count: category.count }) },
    `${percent(category.fraction)} · ${category.grade}`,
    exams.length ? [" ", h("span", { class: "sl-exam-replaced-by sl-exam-quiet" }, t("exam.gradebook.examReplaced", { exams: exams.join(", ") }))] : null
  );
}

/** A proposal for reading: "2 (81.5 %)", or a dash without one. */
function proposalText(proposal) {
  return proposal ? `${proposal.grade} (${percent(proposal.fraction)})` : "–";
}

/** The winter grade the year builds on: "1 (override)", "2", or a dash. */
function winterText(winter) {
  if (!winter || winter.grade === null) return "–";
  return winter.overridden ? t("exam.gradebook.overridden", { grade: winter.grade }) : String(winter.grade);
}

/** What the categories of a row are, for the proposal's tooltip. */
function categoriesTitle(rowCategories) {
  return categories
    .filter((category) => rowCategories[category])
    .map((category) => `${categoryLabels[category]}: ${percent(rowCategories[category].fraction)}`)
    .join("\n");
}

/** Today as an ISO date, the calendar day in Vienna. */
function today() {
  return viennaLocal(new Date()).date;
}

/** The day before an ISO date. */
function dayBefore(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

/** The first and last day of `semester` in `year`. */
function semesterRange(year, semester) {
  return semester === "ws" ? [year.startsOn, dayBefore(year.summerStartsOn)] : [year.summerStartsOn, year.endsOn];
}

/** A date for a new column: today, or the semester's nearer end. */
function defaultDate(year, semester) {
  const [from, to] = semesterRange(year, semester);
  const date = today();
  if (date < from) return from;
  if (date > to) return to;
  return date;
}

/** True for a column added without a name, which is named by its ISO date. */
function namedByDate(column) {
  return column.name === column.date;
}

/**
 * A column's header as lines of text (gradebook-dense-sheet D6): its name -
 * left out for a column named by its date - and below it, smaller, its day
 * without the year and its maximum. CSS cuts the name after two lines of
 * about twelve characters, so the column stays as narrow as its result
 * fields; the full name stays in the tooltip and the accessible label.
 */
function columnLines(column) {
  // A project's end grade is headed as such; the project's heading above holds its name and date.
  if (column.kind === "project") return [h("span", { class: "sl-exam-column-day" }, t("exam.gradebook.endGrade"))];
  return [
    namedByDate(column) ? null : h("b", { class: "sl-exam-column-name" }, column.name),
    h(
      "span",
      { class: "sl-exam-column-meta" },
      h("span", { class: "sl-exam-column-day" }, format.dayMonth(column.date)),
      column.maxPoints === null ? null : [" ", h("span", { class: "sl-exam-column-max" }, `/${format.number(column.maxPoints)}`)]
    ),
    hasGroupFactor(column) ? h("span", { class: "sl-exam-group-factor-mark" }, t("exam.gradebook.groupFactorMark")) : null,
    unreleased(column) ? releaseMark(true) : null,
  ];
}

/**
 * True for a test, short test or homework column that is not released, an
 * offline test's included (column-grade-release D6). Only a column with a
 * release carries `released`.
 */
function unreleased(column) {
  return column.released === false;
}

/** True for a column that has a release at all: a test, short test or homework column. */
function hasRelease(column) {
  return typeof column?.released === "boolean";
}

/**
 * The closed-eye mark of an unreleased column, with its tooltip; in a
 * column's header it also says "hidden" in words, so the header stands out by
 * more than the icon (gradebook-dense-sheet D6).
 */
function releaseMark(labelled = false) {
  const text = t("exam.gradebook.releaseMark");
  return h(
    "span",
    { class: "sl-exam-release-mark", title: text, role: "img", "aria-label": text },
    icon("eye-off"),
    labelled ? h("span", { class: "sl-exam-release-hidden", "aria-hidden": "true" }, t("exam.gradebook.releaseHidden")) : null
  );
}

/** A column's details for hovering over its header: name, full date, and maximum or percent. */
function columnTitle(column) {
  const scoring =
    isMark(column) || isGraded(column) ? null : column.maxPoints === null ? t("exam.gradebook.inPercent") : t("exam.gradebook.outOfMax", { max: format.number(column.maxPoints) });
  if (column.kind === "project") return [t("exam.gradebook.endGradeTitle", { name: column.name }), displayDate(column.date), weightLine(column), assessedLine(column)].filter(Boolean).join("\n");
  const factor = hasGroupFactor(column) ? t("exam.gradebook.groupFactorLine", { ratio: ratioText(column.groupFactor) }) : null;
  const release = unreleased(column) ? t("exam.gradebook.releaseMark") : null;
  // An exam says what it does: its kind, its mode and the categories it covers (grade-mean-categories D12).
  const exam = isExam(column) ? [examKindLabels[column.kind], reachText(column.mode, column.categories, column.used ?? categories)] : [];
  return [namedByDate(column) ? null : column.name, displayDate(column.date), ...exam, scoring, factor, weightLine(column), assessedLine(column), release].filter(Boolean).join("\n");
}

/** "Competences: 1 Explain, 2 Design": what a column assesses, or null (curriculum-competences D7). The sheet gives a column its curriculum's `known`. */
function assessedLine(column) {
  const ids = assessedIds(column);
  return ids.length > 0 && column.known ? t("exam.competences.assesses", { names: namesOf(column.known, ids) }) : null;
}

/** Whether a column takes a weight: every one but a project's `+`/`−` column, which counts nowhere (column-weight D6). */
function hasWeight(column) {
  return !isMark(column);
}

/** "counts 90 %" for a column whose weight is not 100 %, else null. */
function weightLine(column) {
  return hasWeight(column) && (column.weight ?? 100) !== 100 ? t("exam.gradebook.weightCounts", { weight: column.weight }) : null;
}

/** A weight as typed into the weight row: a whole number from 0 to 200, or null. */
function readWeight(text) {
  const trimmed = String(text).trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const weight = Number(trimmed);
  return weight <= 200 ? weight : null;
}

function courseTitle(course) {
  return `${course.subject} – ${displayClass(course.className)} – ${course.year.name}`;
}

/**
 * A table in its own sideways-scrolling wrapper, with marked rows and its
 * sticky cells kept in place. The sheet's wrapper (`frame`) also scrolls
 * down, at most one screen high, so its header can stay in view below the
 * bar (gradebook-dense-sheet D4).
 */
function scrollingTable(table, { frame = false } = {}) {
  markRows(table);
  stickyColumns(table);
  return h("div", { class: frame ? "sl-exam-scroll sl-exam-sheet-frame" : "sl-exam-scroll" }, table);
}

// ---------------------------------------------------------- the sheet

/**
 * The grade `fraction` reaches on `scale` (`[{ grade, minPercent }]`), by the
 * rule of `gradeFor` in `exam/grading.js`: the best grade whose threshold it
 * reaches, compared in basis points.
 */
function gradeOn(fraction, scale) {
  const reached = Math.round(fraction * 10000);
  for (const { grade, minPercent } of [...scale].sort((a, b) => a.grade - b.grade)) {
    if (reached >= Math.round(minPercent * 100)) return grade;
  }
  return 5;
}

/**
 * The hover text of a result that the sheet shows as its grade: the points
 * out of the maximum and the percentage for a column with a maximum - "18/26
 * · 69,2 %" -, the percentage alone for a test on paper and for a column in
 * percent, with its factor A:B where it raised the result.
 */
function testResultTitle(column, result) {
  if (!result) return null;
  if (column.paper || column.maxPoints === null) return entryResult({ ...result, maxPoints: null });
  return `${format.number(result.points)}/${format.number(column.maxPoints)} · ${percent(result.value)}`;
}

/** What a result field shows for a stored result in `column`; a test's computed result shows as its grade on `scale`. */
function cellText(column, result, scale = []) {
  if (!result) return "";
  // An online test's or a test on paper's result: the grade it counts as, the points on hover.
  if (column.paper || column.readOnly) return String(gradeOn(result.value, scale));
  // A column typed in points or percent, where the sheet cannot be edited: its grade, the typed value on hover.
  if (isPointsTest(column) && scale.length > 0) return String(gradeOn(result.value, scale));
  if (isMark(column)) return result.value === 1 ? "+" : "−";
  if (isGraded(column)) return String(result.grade);
  if (column.maxPoints !== null) return numberText(result.points);
  // The percentage entered, not the one a factor A:B raised it to.
  return numberText(Math.round((result.enteredValue ?? result.value) * 10000) / 100);
}

/**
 * The value a factor A:B makes a result count as, shown after its field:
 * "→ 90 %", with the factor and group on hover; empty for any other result.
 */
function showCounted(counted, result) {
  const raised = Boolean(result && result.factor > 1);
  counted.hidden = !raised;
  counted.textContent = raised ? `→ ${percent(result.value)}` : "";
  if (raised) counted.title = t("exam.gradebook.countedValue", { value: percent(result.value), factor: format.fixed(result.factor), group: result.group });
  else counted.removeAttribute("title");
}

/**
 * What a typed value means for `column`: `{ body }` to store, `{ empty }` to
 * remove the result, or `{ reason }` when the field refuses it before any
 * request.
 */
function readCell(column, text) {
  const trimmed = text.trim();
  if (trimmed === "") return { empty: true };
  if (isMark(column)) {
    const mark = trimmed.replace("−", "-");
    return mark === "+" || mark === "-" ? { body: { mark } } : { reason: t("exam.gradebook.markRefused") };
  }
  if (isParticipation(column)) {
    if (/^[1-5]$/.test(trimmed)) return { body: { grade: Number(trimmed) } };
    // A shortcut goes out as typed; the server turns it into its grade (design D1).
    return trimmed in participationShortcuts ? { body: { mark: trimmed } } : { reason: t("exam.gradebook.participationRefused") };
  }
  if (isGraded(column)) return /^[1-5]$/.test(trimmed) ? { body: { grade: Number(trimmed) } } : { reason: t("exam.gradebook.gradeRefused") };
  const value = parseNumber(trimmed);
  if (Number.isNaN(value)) return { reason: t("exam.gradebook.numberRefused") };
  return { body: column.maxPoints !== null ? { points: value } : { percent: value } };
}

/** Puts the focus into a note field with the cursor at its `caret` end. */
function focusNote(field, caret = "end") {
  focusField(field);
  const at = caret === "start" ? 0 : field.value.length;
  field.setSelectionRange(at, at);
}

/**
 * A semester's two texts (`gradebook`): each field's label, which says who
 * sees it, and its field's name for a screen reader.
 */
const semesterNoteLabels = {
  privateNote: { label: () => t("exam.gradebook.privateNoteLabel"), field: (person) => t("exam.gradebook.privateNoteFor", { person }) },
  feedback: { label: () => t("exam.gradebook.feedbackLabel"), field: (person) => t("exam.gradebook.feedbackFor", { person }) },
};

/** The most lines a note field grows to; more scroll inside it. */
const noteLines = 6;

/** Whether the browser sizes a note field itself (`field-sizing: content`). */
const sizesNotes = typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content");

/**
 * Lets a note field grow with its text up to `noteLines` lines, where the
 * browser cannot (`field-sizing: content`): its height is set from its text
 * as it is shown and as it is typed into.
 */
function growNote(field) {
  if (sizesNotes) return;
  const fit = () => {
    field.style.height = "auto";
    const line = parseFloat(getComputedStyle(field).lineHeight) || 18;
    field.style.height = `${Math.min(field.scrollHeight, line * noteLines + 8)}px`;
  };
  field.addEventListener("focus", fit);
  field.addEventListener("input", fit);
  requestAnimationFrame(() => field.isConnected && fit());
}

/**
 * The key hint on the sheet's line (gradebook-note-hint D4): the keys for
 * notes that apply where the focus is, a result field or a note field, and
 * nothing elsewhere. It keeps the room of its longer text, so the line's
 * other items stay in place, and is no live region: it would speak on every
 * arrow key. `follow(root)` lets it follow the focus inside `root`.
 */
function keyHint() {
  const inResult = t("exam.gradebook.keysResult");
  const inNote = t("exam.gradebook.keysNote");
  const hint = h("span", { class: "sl-exam-key-hint" });
  hint.style.minWidth = `${Math.max(inResult.length, inNote.length)}ch`;
  const show = (focused) => {
    const text = focused?.matches?.("textarea.sl-exam-note") ? inNote : focused?.matches?.("input.sl-exam-cell") ? inResult : "";
    if (hint.textContent !== text) hint.textContent = text;
  };
  hint.follow = (root) => {
    root.addEventListener("focusin", (event) => show(event.target));
    // Told where the focus goes, so moving between cells does not flicker.
    root.addEventListener("focusout", (event) => show(root.contains(event.relatedTarget) ? event.relatedTarget : null));
  };
  return hint;
}

/** "Aigner L.": a student's family name and the first letter of the given name, for a narrow screen (gradebook-dense-sheet D9). */
function shortName(person) {
  const initial = typeof person.givenName === "string" ? [...person.givenName.trim()][0] : null;
  if (!person.familyName || !initial) return displayPerson(person);
  return t("exam.gradebook.shortName", { family: person.familyName, initial });
}

/** What a homework's delete says about its handout: the file stays in the corpus (`homework-handout`). */
function homeworkDeleteNote(column) {
  return column.handout?.path ? t("exam.homework.handout.deleteStays", { path: column.handout.path }) : null;
}

/**
 * The delete button of a column or a project (`exam-ui-conventions`): a
 * second click while it holds neither results nor notes, else the dialog that
 * names them. `marks` are a project's `+`/`−` columns, which go with it; its
 * note count holds theirs already. The server deletes only what was named:
 * `results` and `notes` go along, and a changed number is refused.
 */
function deleteColumnButton({ course, column, marks = [], semester, stays, line, done }) {
  const isProject = column.kind === "project";
  const results = () => column.results + marks.reduce((sum, mark) => sum + mark.results, 0);
  const notes = () => column.notes ?? 0;
  const handouts = isProject ? column.handouts ?? 0 : 0;
  const remove = () => examApi(`/assessments/${column.id}`, { method: "DELETE", body: { expected: { results: results(), notes: notes() } } });
  // After a refusal: what the columns hold now.
  const refresh = async () => {
    const overview = await examApi(`/courses/${course.id}/gradebook?semester=${semester}`);
    for (const known of [column, ...marks]) {
      const now = overview.columns.find((candidate) => candidate.id === known.id);
      if (now) Object.assign(known, { results: now.results, notes: now.notes });
    }
  };
  const label = isProject ? t("exam.gradebook.deleteProject") : t("exam.gradebook.deleteColumn");
  const className = isProject ? "sl-exam-delete-column sl-exam-delete-project" : "sl-exam-delete-column";
  const also = [handouts > 0 ? t("exam.projects.deleteHandoutsArmed", { count: handouts }) : null, isProject ? null : homeworkDeleteNote(column), stays].filter(Boolean);
  if (results() === 0 && notes() === 0) {
    const armed = !isProject
      ? t("exam.gradebook.deleteEmptyColumnArmed")
      : marks.length > 0
        ? t("exam.gradebook.deleteProjectArmed", { count: marks.length })
        : t("exam.gradebook.deleteEmptyProjectArmed");
    return confirmButton({
      class: className,
      label,
      armed: [armed, ...also].join(" "),
      action: (event) => act(event.target, line, async () => done(await remove())),
    });
  }
  return dangerButton({
    class: className,
    label,
    describe: () => ({
      title: isProject ? t("exam.danger.projectTitle", { name: column.name }) : t("exam.danger.columnTitle", { name: column.name }),
      losses: [
        results() > 0 ? t("exam.retention.results", { count: results() }) : null,
        notes() > 0 ? t("exam.retention.notes", { count: notes() }) : null,
        marks.length > 0 ? t("exam.danger.markColumns", { count: marks.length }) : null,
      ],
      note: also.join(" "),
      confirm: results() > 0 ? t("exam.danger.resultsConfirm", { count: results() }) : t("exam.danger.notesConfirm", { count: notes() }),
    }),
    action: remove,
    onRefused: refresh,
    done,
  });
}

class GradebookView extends ExamElement {
  /** The course's id: given directly, or looked up by class and subject. */
  async courseId() {
    const { course, class: className, subject, year } = this.params;
    if (/^\d+$/.test(course ?? "")) return course;
    const query = new URLSearchParams({ class: className ?? "", subject: subject ?? "" });
    if (year) query.set("year", year);
    return (await examApi(`/course-lookup?${query}`)).id;
  }

  async load() {
    this.resolvedId ??= await this.courseId();
    const semester = this.semester ?? this.params.semester ?? "";
    // The course's binding to the submission platform, for the creation dialog's option (`submission-platform`).
    const [overview, submission] = await Promise.all([
      examApi(`/courses/${this.resolvedId}/gradebook${semester ? `?semester=${semester}` : ""}`),
      courseSubmission(this.resolvedId).catch(() => null),
    ]);
    this.submission = submission;
    return overview;
  }

  render(overview) {
    this.rowShows = new Map();
    // The events the course sees (`calendar-events`): marked in the date pickers, and the grade deadline's hint at a column.
    this.events = overview.events ?? [];
    const { course, semester } = overview;
    // On a page the heading names the page only; the bar names course and semester (design D6).
    const onPage = this.params.page === "1";
    // On a page the module bar chooses the semester; an embed has no bar.
    const picker = onPage
      ? null
      : h(
          "select",
          {
            "data-sl-reads": "",
            "aria-label": t("exam.gradebook.semesterLabel"),
            onchange: (event) => {
              this.semester = event.target.value;
              this.reload();
            },
          },
          Object.entries(semesterLabels).map(([value, label]) => h("option", { value, selected: value === semester }, label))
        );
    this.line = messageLine();
    // Every category in use is shown with its weight, even without columns yet;
    // one at 0 % is not (gradebook-presentations-projects design D4).
    // The scale a test's result is shown as a grade on.
    this.scale = overview.scale ?? [];
    // The columns switched to their typed values: kept while the element lives, across a redraw and a
    // change of the semester shown, and gone with the page (grade-mean-categories D8).
    this.typedColumns ??= new Set();
    // An exam's header and cells name only the categories the course uses.
    for (const column of overview.columns) if (isExam(column)) column.used = course.categoriesInUse;
    // The curriculum's competences, and who is missing an assessment of which: the server's answer (curriculum-competences D7).
    // Each under its legal competence where the curriculum holds any; the course's coverage of those goes with the line (legal-competences L7).
    this.competences = withLegal(overview.competences ?? [], overview.legalCompetences ?? []);
    for (const column of overview.columns) column.known = this.competences;
    this.missing = overview.missing ?? null;
    this.missingMarks = new Map();
    this.notAssessed = this.missing ? notAssessedLine(this.competences) : null;
    this.notAssessed?.show(this.missing.notAssessed, overview.legalCoverage?.course, this.missing.coveredEarlier, this.missing.assessedEarlier);
    const groups = [
      ...course.categoriesInUse.map((category) => ({ category, columns: overview.columns.filter((column) => column.category === category) })),
      // The exams: a group that is no category, after the last one (grade-mean-categories D12).
      { category: "exams", exams: true, columns: overview.columns.filter(isExam) },
    ];
    // A closed year's sheet shows every result as text (exam-year-change D1).
    const open = !course.year.closed;
    this.columns = overview.columns;
    const explanation = [
      h("p", {}, t("exam.gradebook.hintResults")),
      h("p", {}, t("exam.gradebook.hintArrows")),
      open ? h("p", {}, t("exam.gradebook.hintNotes")) : null,
    ].filter(Boolean);
    const title = t("exam.gradebook.embedHeading", { course: courseTitle(course) });
    const hint = open && overview.students.length ? keyHint() : null;
    const root = h(
      "div",
      { class: "sl-exam" },
      onPage ? pageHelp({ id: "gradebook", content: explanation }) : helpSection({ id: "gradebook", title, content: explanation, level: "h3" }),
      // One line above the sheet (gradebook-dense-sheet D8): on a page the bar's
      // tab leads to the grading scale; an embed has no bar, so it keeps it.
      h(
        "div",
        { class: "sl-exam-actions sl-exam-gradebook-actions" },
        picker,
        open ? saveStatus() : null,
        hint,
        this.releaseSummary(overview, open),
        linkButton({ label: t("exam.gradebook.configSheet"), href: `/exam/courses/${course.id}`, class: "sl-exam-gradebook-config" }),
        onPage ? null : linkButton({ label: t("exam.gradebook.gradingScale"), href: `/exam/scale?course=${course.id}`, class: "sl-exam-gradebook-scale" }),
        onPage ? null : linkButton({ label: t("exam.gradebook.openAsPage"), href: `/exam/courses/${course.id}/gradebook?semester=${semester}` })
      ),
      this.notAssessed,
      overview.students.length
        ? this.sheet(overview, groups, overview.students, open, true)
        : h("p", {}, t("exam.gradebook.emptyRoster"), " ", linkButton({ label: t("exam.gradebook.toRoster"), href: `/exam/classes/${course.classId}`, class: "sl-exam-to-roster" })),
      overview.left.length ? [h("h4", {}, t("exam.gradebook.leftHeading", { count: overview.left.length })), this.sheet(overview, groups, overview.left, false)] : null,
      this.line
    );
    hint?.follow(root);
    return readOnlyFor(course.year, root);
  }

  /**
   * Who is missing what, asked of the server anew after a saved result or tick
   * (curriculum-competences D7): several saves in a row ask once. The marks
   * and the line follow without a reload.
   */
  refreshMissing() {
    if (!this.missing) return;
    clearTimeout(this.missingTimer);
    this.missingTimer = setTimeout(async () => {
      try {
        const { missing, legalCoverage } = await examApi(`/courses/${this.resolvedId}/missing-competences`);
        if (!missing) return;
        this.missing = missing;
        for (const [username, mark] of this.missingMarks) mark.show(missing.students[username], missing.studentsEarlier?.[username]);
        this.notAssessed?.show(missing.notAssessed, legalCoverage?.course, missing.coveredEarlier, missing.assessedEarlier);
      } catch {
        // What was saved is saved; the marks follow the next time the sheet loads.
      }
    }, 250);
  }

  /**
   * The release notice (gradebook-dense-sheet D7): while the semester shown
   * holds columns that are not released, one line says how many and how many
   * results their students do not see. It cannot be dismissed. Choosing it
   * opens a list with one line per such column in the sheet's order - the
   * column, how many results its students do not see yet or that none is
   * entered, and "Release all" (column-grade-release D6). A release takes the
   * column's line and its header's mark away and recounts, without a reload;
   * the notice goes with the last line. A closed year lists without buttons.
   */
  releaseSummary(overview, open) {
    const pending = overview.columns.filter(unreleased);
    if (!pending.length) return null;
    const text = h("span", { class: "sl-exam-release-summary-text" });
    const list = h("ul", { class: "sl-exam-release-list", hidden: true });
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-release-summary-toggle",
        "aria-expanded": "false",
        "data-sl-reads": "",
        onclick: () => {
          list.hidden = !list.hidden;
          toggle.setAttribute("aria-expanded", String(!list.hidden));
        },
      },
      releaseMark(),
      text
    );
    const summary = h("div", { class: "sl-exam-release-summary" }, toggle, list);
    const count = () => {
      const results = pending.reduce((sum, column) => sum + column.results, 0);
      text.textContent = [
        t("exam.gradebook.releaseSummary", { count: pending.length }),
        results > 0 ? t("exam.gradebook.releaseSummaryResults", { count: results }) : null,
      ]
        .filter(Boolean)
        .join(" · ");
    };
    const released = (column, item) => {
      column.released = true;
      pending.splice(pending.indexOf(column), 1);
      item.remove();
      for (const head of this.querySelectorAll(`thead th[data-column="${CSS.escape(String(column.id))}"]`)) {
        head.classList.remove("sl-exam-unreleased");
        for (const mark of head.querySelectorAll(".sl-exam-release-mark")) mark.remove();
        head.title = columnTitle(column);
      }
      if (pending.length) count();
      else summary.remove();
    };
    for (const column of pending) {
      const line = messageLine();
      const item = h(
        "li",
        {
          class: "sl-exam-release-notice",
          "data-column": String(column.id),
          // An offline test's line keeps naming its test, for the checks that look for it.
          ...(column.testId ? { "data-test": String(column.testId) } : {}),
        },
        h(
          "span",
          {},
          column.results > 0
            ? t("exam.gradebook.releaseNotice", { name: column.name, count: column.results })
            : t("exam.gradebook.releaseNoticeEmpty", { name: column.name })
        ),
        open ? [" ", releaseAllButton(column.testId ? { testId: column.testId } : { columnId: column.id }, line, () => released(column, item))] : null,
        line
      );
      list.append(item);
    }
    count();
    return summary;
  }

  /**
   * The leading columns' headings, left to right, each with its long form for
   * hovering: the year view adds the winter grade it builds on.
   */
  leading(semester, toggle) {
    const student = { label: t("exam.gradebook.student") };
    const candidate = { label: t("exam.participant.column"), title: t("exam.participant.columnLong") };
    // One grade column holds proposal, override and grade (gradebook-dense-sheet D1).
    const grade = { label: t("exam.gradebook.actualGrade"), title: t("exam.gradebook.gradeColumnLong") };
    const winter = { label: t("exam.gradebook.winter") };
    const names = toggle ? [student, candidate] : [student];
    return semester === "ss" ? [...names, winter, grade] : [...names, grade];
  }

  /**
   * The sheet: the leading columns, then the categories as headings spanning
   * their columns, each column's name, date and maximum below, and a field
   * per student and column. `editable` is false for those who left the roster.
   * An editable sheet has the Matura toggle beside the name, unless this
   * instance has no directory to write to or the class is below the fifth
   * year (`exam-participant-role`).
   */
  sheet(overview, allGroups, rows, editable, weights = false) {
    const { course, semester } = overview;
    // The exams' group shows on every editable sheet, on one that cannot be edited only with a column.
    const groups = allGroups.filter((group) => !group.exams || editable || group.columns.length > 0);
    const addable = (group) => group.exams || Boolean(addableKinds[group.category]);
    const groupLabel = (group) => (group.exams ? t("exam.gradebook.exams") : categoryLabels[group.category]);
    const toggle = editable && overview.participants?.state !== undefined && !["unavailable", "notMaturaClass"].includes(overview.participants.state);
    const leading = this.leading(semester, toggle);
    // A project shown adds a heading row between the categories and the
    // columns (design D5); every other header then spans both.
    const projects = overview.columns.filter((column) => column.kind === "project");
    const span = projects.length ? "2" : null;
    const headRow = h(
      "tr",
      {},
      leading.map(({ label, title }, index) =>
        h("th", { rowspan: projects.length ? "3" : "2", "data-sticky": String(index), class: index === leading.length - 1 ? "sl-exam-leading-head sl-exam-leading-end" : "sl-exam-leading-head", title }, label)
      ),
      groups.map((group) =>
        h(
          "th",
          { colspan: String(Math.max(1, group.columns.length)), class: group.exams ? "sl-exam-category sl-exam-exams" : "sl-exam-category", "data-group": group.category },
          // The exams' heading carries no weight: an exam belongs to no category.
          group.exams ? groupLabel(group) : t("exam.gradebook.categoryWeight", { category: groupLabel(group), weight: course.weights[group.category] }),
          editable && addable(group)
            ? h("button", { type: "button", class: "sl-exam-icon-button sl-exam-add", title: t("exam.gradebook.addColumnTo", { category: groupLabel(group) }), "aria-label": t("exam.gradebook.addColumnTo", { category: groupLabel(group) }), onclick: () => this.columnDialog(course, semester, null, group.category) }, icon("plus"))
            : null
        )
      )
    );
    const columnRow = h(
      "tr",
      {},
      groups.map((group) => {
        if (!group.columns.length) {
          return h("th", { rowspan: span, class: "sl-exam-column-head sl-exam-quiet", title: addable(group) ? t("exam.gradebook.noColumns") : t("exam.gradebook.noTests") }, "–");
        }
        if (group.category === "projects") return projects.map((project) => this.projectHead(overview, project, editable));
        return group.columns.map((column) => this.columnHead(course, column, editable, semester, span));
      })
    );
    const projectRow = projects.length
      ? h(
          "tr",
          { class: "sl-exam-project-columns" },
          groups.find((group) => group.category === "projects").columns.map((column) => this.columnHead(course, column, editable, semester))
        )
      : null;
    const ordered = groups.flatMap((group) => group.columns);
    const body = h(
      "tbody",
      {},
      rows.map((row, rowIndex) => this.studentRow(overview, groups, ordered, row, rowIndex, editable, toggle))
    );
    // The row of weights below every student (column-weight D6): in `<tfoot>`, so row marking and the arrow keys keep to the students.
    const foot = weights ? h("tfoot", {}, this.weightRow(overview, groups, leading.length, editable)) : null;
    const table = h("table", { class: "sl-exam-table sl-exam-sheet sl-exam-gradebook", "data-columns": String(ordered.length) }, h("thead", {}, headRow, columnRow, projectRow), body, foot);
    if (editable) table.addEventListener("keydown", (event) => this.arrowKey(table, event));
    // A field reached in any way - Tab included - is shown whole once the
    // marked row has taken its layout, which can widen the cells after the
    // browser's own scroll (gradebook-dense-sheet D5).
    table.addEventListener("focusin", (event) => {
      const field = event.target;
      if (!field.matches?.("input.sl-exam-cell, textarea.sl-exam-note")) return;
      requestAnimationFrame(() => {
        if (document.activeElement === field) field.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    });
    return scrollingTable(table, { frame: true });
  }

  /**
   * A column's header: its day and its maximum as text, with the name and
   * the full details on hover. An editable column's header is a button that
   * fills the cell and opens the column's dialog. An online test's column is
   * the test's: its day links to the test, and nothing in it is edited or
   * deleted here. An offline test's column is edited like any other, with a
   * link to its test beside the button (`offline-test`).
   */
  columnHead(course, column, editable, semester, rowspan = null) {
    const cell = this.columnHeadCell(course, column, editable, semester, rowspan);
    // A column switched to its typed values says so in its header (grade-mean-categories D8).
    if (editable && this.typedColumns?.has(column.id)) cell.append(typedMark());
    // An unreleased offline test's header is tinted, not only marked (offline-test-grade-release D6).
    if (unreleased(column)) cell.classList.add("sl-exam-unreleased");
    // A column after the grade deadline of its semester: a mark with the hint as its tooltip (`calendar-events`, D7).
    const hint = column.date ? deadlineText(this.events, course.year, column.date) : null;
    if (hint) {
      cell.append(h("span", { class: "sl-exam-column-deadline", role: "img", "aria-label": hint, title: hint }, eventMark("grade-deadline")));
      cell.title = [cell.title, hint].filter(Boolean).join("\n");
    }
    return cell;
  }

  columnHeadCell(course, column, editable, semester, rowspan = null) {
    const head = { class: "sl-exam-column-head", "data-column": String(column.id), title: columnTitle(column), rowspan };
    // A test column's evaluation, a control of its own beside the header's
    // button or link, never inside it (test-evaluation design D4).
    const evaluation = evaluatedCategories.includes(column.category) ? evaluationButton(course.id, column.id, column.name) : null;
    if (column.readOnly && !column.paper) {
      return h(
        "th",
        { ...head, class: "sl-exam-column-head sl-exam-column-online" },
        h("a", { href: `/exam/tests/${column.testId}`, "aria-label": t("exam.gradebook.openTest", { name: column.name }) }, columnLines(column)),
        evaluation
      );
    }
    const testLink = column.testId
      ? h("a", { href: `/exam/tests/${column.testId}`, class: "sl-exam-icon-button sl-exam-column-test-link", "aria-label": t("exam.gradebook.openTest", { name: column.name }), title: t("exam.gradebook.openTest", { name: column.name }) }, icon("external-link"))
      : null;
    if (!editable) return h("th", { ...head, "data-column": null }, columnLines(column), testLink, evaluation);
    // A project's end grade is edited through the project's heading above it.
    if (column.kind === "project") return h("th", { ...head, class: "sl-exam-column-head sl-exam-end-grade" }, columnLines(column));
    return h(
      "th",
      head,
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-column-edit",
          "aria-label": t("exam.gradebook.editNamedColumn", { name: column.name }),
          onclick: () => this.columnDialog(course, semester, column, isExam(column) ? "exams" : column.category),
        },
        columnLines(column)
      ),
      testLink,
      evaluation
    );
  }

  /**
   * A project's heading, spanning its mark columns and its end grade: its
   * name opens the project's dialog, its `+` adds a mark column (design D5).
   */
  projectHead(overview, project, editable) {
    const { course, semester } = overview;
    const marks = overview.columns.filter((column) => column.projectId === project.id);
    const head = { colspan: String(marks.length + 1), class: "sl-exam-project", "data-project": String(project.id), title: [project.name, displayDate(project.date)].join("\n") };
    if (!editable) return h("th", head, project.name);
    return h(
      "th",
      head,
      h("button", { type: "button", class: "sl-exam-project-edit", "aria-label": t("exam.gradebook.editProject", { name: project.name }), onclick: () => this.columnDialog(course, semester, project, "projects", { marks }) }, project.name),
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-icon-button sl-exam-add",
          title: t("exam.gradebook.addMarkColumn", { project: project.name }),
          "aria-label": t("exam.gradebook.addMarkColumn", { project: project.name }),
          onclick: () => this.columnDialog(course, semester, null, "projects", { project }),
        },
        icon("plus")
      )
    );
  }

  /**
   * The sheet's last row (column-weight D6): the label over the leading
   * columns, then each column's weight in percent, saved as it changes - a
   * hand-entered or paper column through its column, an online test through
   * its test. A project's `+`/`−` column has an empty cell. A weight other than
   * 100 % stands out and is named in the header's hover. Read-only where the
   * sheet is: `readOnlyFor` disables the fields of a past year.
   */
  weightRow(overview, groups, leadingCount, editable) {
    const { course, semester } = overview;
    const label = h("th", { scope: "row", colspan: String(leadingCount), "data-sticky": "0", class: "sl-exam-weight-label sl-exam-leading-end", title: t("exam.gradebook.weightRowLong") }, t("exam.gradebook.weightRow"));
    const cells = groups.map((group) =>
      group.columns.length ? group.columns.map((column) => this.weightCell(course, semester, column, editable)) : h("td", {})
    );
    return h("tr", { class: "sl-exam-weight-row" }, label, cells);
  }

  weightCell(course, semester, column, editable) {
    if (!hasWeight(column)) return h("td", { "data-column": String(column.id) });
    const weight = column.weight ?? 100;
    const cell = h("td", { "data-column": String(column.id), class: weight === 100 ? null : "sl-exam-weight-changed" });
    const field = h("input", {
      // Text, not `number`: a wheel or an arrow key over the field must not change a weight unnoticed.
      type: "text",
      inputmode: "numeric",
      maxlength: "3",
      autocomplete: "off",
      class: "sl-exam-weight",
      value: String(weight),
      disabled: !editable,
      "data-weight": String(column.id),
      "aria-label": t("exam.gradebook.weightOf", { name: column.name }),
    });
    const online = column.readOnly && !column.paper;
    saveOnChange(field, {
      check: (text) => (readWeight(text) === null ? t("exam.errors.gradebook.weightRange") : null),
      save: (text) =>
        online
          ? examApi(`/tests/${column.testId}/weight`, { method: "PUT", body: { weight: readWeight(text) } })
          : examApi(`/assessments/${column.id}`, { method: "PUT", body: { weight: readWeight(text) } }),
      onSaved: (answer) => {
        column.weight = answer?.weight ?? readWeight(field.value);
        cell.classList.toggle("sl-exam-weight-changed", column.weight !== 100);
        const head = cell.closest("table")?.querySelector(`thead th[data-column="${CSS.escape(String(column.id))}"]`);
        if (head) head.title = columnTitle(column);
        this.refreshProposals(course, semester);
      },
    });
    cell.append(field, h("span", { class: "sl-exam-weight-unit", "aria-hidden": "true" }, " %"));
    return cell;
  }

  /** Every attending student's proposal again, after a weight changed it; the fields stay as they are. */
  async refreshProposals(course, semester) {
    try {
      const overview = await examApi(`/courses/${course.id}/gradebook?semester=${semester}`);
      for (const row of overview.students) this.rowShows?.get(row.username)?.(row);
    } catch {
      // The weight is saved; the proposals show it the next time the sheet loads.
    }
  }

  /**
   * One student's row: the leading cells - the name, the Matura toggle where
   * the sheet offers it, the winter grade in the year view, and the grade
   * cell - then one field per column.
   */
  studentRow(overview, groups, ordered, row, rowIndex, editable, toggle) {
    const { course, semester } = overview;
    const winterCell = semester === "ss" ? h("td", { class: "sl-exam-winter" }) : null;
    // The grade closes the leading columns; a thicker line parts them from the results.
    const grade = this.gradeCell(overview, row, editable);
    // The row exists before the first draw; every redraw recolours it by the effective grade.
    let studentTr = null;
    const show = (values) => {
      grade.show(values);
      if (winterCell && values.winter !== undefined) winterCell.textContent = winterText(values.winter);
      if (studentTr) setTone(studentTr, gradeTone(grade.effective()));
    };

    // The photo or initials before the name (`student-photos`); the cell carries the candidate's marking.
    // The name in full and short ("Aigner L."), which CSS shows up to 700 px (gradebook-dense-sheet D9).
    const full = displayPerson(row);
    const nameLink = h(
      "a",
      { href: `/exam/courses/${course.id}/students/${encodeURIComponent(row.username)}?semester=${semester}`, title: full },
      h("span", { class: "sl-exam-name-full" }, full),
      h("span", { class: "sl-exam-name-short", "aria-hidden": "true" }, shortName(row))
    );
    const missing = this.missing ? missingMark(this.competences) : null;
    if (missing) {
      missing.show(this.missing.students[row.username], this.missing.studentsEarlier?.[row.username]);
      this.missingMarks.set(row.username, missing);
    }
    const nameCell = h("td", { class: "sl-exam-name" }, personLabel(row, { name: nameLink }), missing);
    const markName = (held) => {
      nameCell.classList.toggle("sl-exam-participant", held);
      if (held) nameCell.title = t("exam.participant.candidate");
      else nameCell.removeAttribute("title");
      nameCell.querySelector(".sl-exam-visually-hidden")?.remove();
      if (held) nameLink.append(candidateNote());
      // The accessible name is the full name, whichever form is shown.
      nameLink.setAttribute("aria-label", held ? `${full}${candidateNote().textContent}` : full);
    };
    markName(row.examParticipant === true);

    const leadingCells = [
      nameCell,
      toggle ? h("td", { class: "sl-exam-participant-cell" }, this.participantToggle(overview, row, markName)) : null,
      winterCell,
      grade.cell,
    ].filter(Boolean);
    leadingCells.forEach((cell, index) => cell.setAttribute("data-sticky", String(index)));

    const fieldCells = groups.map((group) =>
      group.columns.length
        ? group.columns.map((column) => this.resultCell(course, column, ordered.indexOf(column), row, rowIndex, editable, show))
        : h("td", {})
    );
    studentTr = h("tr", { class: row.leftAt ? "sl-exam-left" : null, "data-student": row.username }, leadingCells, fieldCells);
    show(row);
    // A changed weight redraws every attending student's proposal through this (column-weight D6).
    if (editable) (this.rowShows ??= new Map()).set(row.username, show);
    return studentTr;
  }

  /**
   * A student's grade cell (gradebook-dense-sheet D1): in one column what
   * proposal, override and grade held - the effective grade, large; the
   * percentage the proposal rests on; a dot where the override decides,
   * named in words for a screen reader; and the marks of the semester's
   * private note (a lock) and feedback (a speech bubble), each filled while
   * its text exists, so the state shows by shape and not by colour alone.
   * Hovering names the proposal, the override and the texts. The cell is one
   * button that opens the grade popover (`gradePopover`). Answers `{ cell,
   * show(values), effective() }`; `show` takes a row or a semester record as
   * the server answers it, and keeps what it does not carry.
   */
  gradeCell(overview, row, editable) {
    const person = displayPerson(row);
    const state = { proposal: null, effective: null, override: null, categories: {}, privateNote: null, feedback: null };
    const value = h("b", { class: "sl-exam-grade-value" });
    const percentage = h("span", { class: "sl-exam-grade-percent" });
    const dot = h("span", { class: "sl-exam-overridden", "aria-hidden": "true" }, "●");
    const lock = icon("lock", "sl-exam-notes-glyph sl-exam-notes-private");
    const bubble = icon("message-square", "sl-exam-notes-glyph sl-exam-notes-feedback");
    const toggle = h(
      "button",
      { type: "button", class: "sl-exam-grade-button", "data-sl-reads": "", "data-grade-of": row.username, "aria-expanded": "false", "aria-haspopup": "true" },
      value,
      percentage,
      dot,
      h("span", { class: "sl-exam-grade-marks" }, lock, bubble)
    );
    const cell = h("td", { class: "sl-exam-grade sl-exam-leading-end" }, toggle);
    const proposalLine = () => `${t("exam.gradebook.proposal")}: ${proposalText(state.proposal)}`;
    const overrideLine = () => `${t("exam.gradebook.teacherOverride")}: ${state.override ?? "–"}`;
    const draw = () => {
      value.textContent = state.effective === null || state.effective === undefined ? "–" : String(state.effective);
      percentage.textContent = state.proposal ? format.percent(state.proposal.fraction, 0) : "";
      dot.hidden = state.override === null;
      lock.classList.toggle("is-filled", state.privateNote !== null);
      bubble.classList.toggle("is-filled", state.feedback !== null);
      toggle.title = [
        proposalLine(),
        state.override === null ? null : overrideLine(),
        categoriesTitle(state.categories ?? {}) || null,
        state.privateNote === null ? null : `${t("exam.gradebook.privateNote")}: ${state.privateNote}`,
        state.feedback === null ? null : `${t("exam.gradebook.feedback")}: ${state.feedback}`,
      ]
        .filter(Boolean)
        .join("\n");
      toggle.setAttribute(
        "aria-label",
        [
          t("exam.gradebook.gradeCellLabel", { person, grade: value.textContent }),
          state.proposal ? t("exam.gradebook.gradeCellProposal", { proposal: proposalText(state.proposal) }) : null,
          state.override === null ? null : t("exam.gradebook.overriddenMark"),
          state.privateNote === null ? null : t("exam.gradebook.privateNote"),
          state.feedback === null ? null : t("exam.gradebook.feedback"),
        ]
          .filter(Boolean)
          .join(", ")
      );
    };
    // Every save in the popover redraws the cell and recolours its row by the effective grade.
    const show = (values) => {
      for (const key of Object.keys(state)) if (values[key] !== undefined) state[key] = values[key] ?? (key === "categories" ? {} : null);
      draw();
      const tr = cell.closest("tr");
      if (tr) setTone(tr, gradeTone(state.effective));
    };
    let open = null;
    toggle.addEventListener("click", () => {
      if (open?.open) {
        open.close();
        return;
      }
      open = this.gradePopover(overview, row, editable, { toggle, state, show, proposalLine });
    });
    return { cell, show, effective: () => state.effective };
  }

  /**
   * The grade popover at a student's grade cell (`gradebook-sheet`): the
   * proposal with its percentage, the override and the two texts of the
   * semester shown, the private note and the feedback, each labelled with who
   * sees it. Editable, the override is a choice and the texts are fields, each
   * saved as it changes; the cell's grade, marks and the row's colour follow
   * each save. Read-only, it shows the same as text. The focus goes into it as
   * it opens, and back to the cell when Escape closes it.
   */
  gradePopover(overview, row, editable, { toggle, state, show, proposalLine }) {
    const { course, semester } = overview;
    const person = displayPerson(row);
    const put = (body) => examApi(`/courses/${course.id}/grades/${encodeURIComponent(row.username)}/${semester}`, { method: "PUT", body });
    const saved = (record) => show(record.semesters[semester]);
    let first = null;
    const override = () => {
      if (!editable) return h("p", { class: "sl-exam-grade-popover-override" }, `${t("exam.gradebook.teacherOverride")}: ${state.override ?? t("exam.gradebook.noOverride")}`);
      const select = h(
        "select",
        { "aria-label": t("exam.gradebook.overrideFor", { person }), class: "sl-exam-override" },
        h("option", { value: "" }, t("exam.gradebook.noOverride")),
        [1, 2, 3, 4, 5].map((grade) => h("option", { value: String(grade), selected: state.override === grade }, String(grade)))
      );
      saveOnChange(select, { save: (value) => put({ override: value ? Number(value) : null }), onSaved: saved });
      first = select;
      return h("label", { class: "sl-exam-semester-note-part" }, h("span", {}, t("exam.gradebook.teacherOverride")), select);
    };
    const part = (kind) => {
      if (!editable) {
        return h(
          "div",
          { class: "sl-exam-semester-note-part" },
          h("span", {}, semesterNoteLabels[kind].label()),
          h("p", { class: "sl-exam-semester-note-text", "data-part": kind }, state[kind] ?? "–")
        );
      }
      const area = h("textarea", { class: "sl-exam-semester-note", rows: "2", "data-part": kind, "aria-label": semesterNoteLabels[kind].field(person) });
      area.value = state[kind] ?? "";
      saveOnChange(area, { save: (value) => put({ [kind]: value }), onSaved: saved });
      growNote(area);
      return h("label", { class: "sl-exam-semester-note-part" }, h("span", {}, semesterNoteLabels[kind].label()), area);
    };
    const shown = popover({
      anchor: toggle,
      content: [h("p", { class: "sl-exam-grade-popover-proposal" }, proposalLine()), override(), part("privateNote"), part("feedback")],
      returnFocus: toggle,
      label: t("exam.gradebook.gradePopover", { person }),
      class: "sl-exam-grade-popover",
      onClose: () => toggle.setAttribute("aria-expanded", "false"),
    });
    shown.element.dataset.gradeOf = row.username;
    toggle.setAttribute("aria-expanded", "true");
    // The texts are readable at once; an editable popover takes the focus.
    if (first) first.focus({ preventScroll: true });
    shown.place();
    return shown;
  }

  /**
   * The Matura toggle of one student: grants or withdraws the course's role
   * (`exam-participant-role`). It keeps showing what Keycloak holds - a refused
   * change leaves it as it was and says why beside the sheet. Disabled while
   * the directory holds nothing yet, with the reason on hover.
   */
  participantToggle(overview, row, markName) {
    const waiting = overview.participants.state === "ready" ? null : directoryNotice(overview.participants.state);
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-action sl-exam-participant-toggle",
        "aria-pressed": String(row.examParticipant === true),
        "aria-label": t("exam.participant.toggleFor", { person: displayPerson(row) }),
        title: waiting ?? t("exam.participant.toggleFor", { person: displayPerson(row) }),
        disabled: waiting !== null,
        "data-student": row.username,
        onClick: () =>
          act(toggle, this.line, async () => {
            const held = toggle.getAttribute("aria-pressed") !== "true";
            const answer = await examApi(`/courses/${overview.course.id}/participants/${encodeURIComponent(row.username)}`, { method: "PUT", body: { held } });
            toggle.setAttribute("aria-pressed", String(answer.held));
            markName(answer.held);
          }),
      },
      "M"
    );
    return toggle;
  }

  /**
   * A student's field in one column, saved as it changes, with the note's mark;
   * the note itself opens in a popover beside the
   * cell (`notePopover`). Read-only text for someone who left. An online
   * test's result is the attempt's, shown as text; its note is the one thing
   * set there, and a click on the cell opens it.
   */
  resultCell(course, column, columnIndex, row, rowIndex, editable, show) {
    const result = row.results[column.id] ?? null;
    const noted = row.notes?.[column.id] ?? null;
    if (!editable) {
      const mark = noted === null ? null : h("span", { class: "sl-exam-note-mark", title: noted, "aria-label": noted });
      if (column.readOnly) {
        return h(
          "td",
          { class: mark ? "sl-exam-online-result sl-exam-noted-cell" : "sl-exam-online-result", "data-column": String(column.id), "data-student": row.username, title: testResultTitle(column, result) },
          cellText(column, result, this.scale),
          mark
        );
      }
      if (isPointsTest(column)) {
        // The grade already includes a factor A:B; the factor stays on hover (design D5).
        return h(
          "td",
          { class: mark ? "sl-exam-noted-cell" : null, "data-column": String(column.id), title: testResultTitle(column, result) },
          cellText(column, result, this.scale),
          mark
        );
      }
      const counted = h("span", { class: "sl-exam-counted" });
      showCounted(counted, result);
      return h("td", { class: mark ? "sl-exam-noted-cell" : null }, cellText(column, result), counted, mark);
    }
    const at = { "data-cell": `${rowIndex}:${columnIndex}` };
    const inPopover = (event) => Boolean(event.target.closest?.(".sl-exam-popover"));
    if (column.readOnly) {
      // Focusable by script only, so Escape in its note has a place to go back to.
      const cell = h(
        "td",
        { class: "sl-exam-online-result sl-exam-noted-cell", "data-column": String(column.id), "data-student": row.username, tabindex: "-1", ...at },
        h("span", { class: "sl-exam-online-text", title: testResultTitle(column, result) }, cellText(column, result, this.scale))
      );
      const note = this.notePopover(course, column, columnIndex, row, rowIndex, noted, cell, null);
      cell.append(note.mark);
      // The press itself moves no focus, so the sheet does not shift under the pointer before the click arrives.
      cell.addEventListener("mousedown", (event) => {
        if (!inPopover(event)) event.preventDefault();
      });
      cell.addEventListener("click", (event) => {
        if (!inPopover(event)) note.open({ focus: true });
      });
      return cell;
    }
    const mark = isMark(column);
    const graded = isGraded(column);
    const participation = isParticipation(column);
    let stored = result;
    // An exam's cell also holds what the exam covers for this student (grade-mean-categories D13).
    let reach = null;
    const field = h("input", {
      type: "text",
      class: mark ? "sl-exam-cell sl-exam-mark" : "sl-exam-cell",
      inputmode: mark || participation ? "text" : graded ? "numeric" : "decimal",
      maxlength: mark || graded ? "1" : null,
      autocomplete: "off",
      value: cellText(column, result),
      "data-row": String(rowIndex),
      "data-col": String(columnIndex),
      "data-assessment": String(column.id),
      "data-student": row.username,
      "aria-label": `${displayPerson(row)} – ${column.name}`,
    });
    // What a factor A:B makes the result count as (offline-test-group-factor D6).
    const counted = h("span", { class: "sl-exam-counted" });
    showCounted(counted, result);
    // A test in points shows its stored result's grade; CSS shows it in place
    // of the field outside the marked row, small after it inside (design D2).
    const pointsGrade = isPointsTest(column) ? h("span", { class: "sl-exam-points-grade" }) : null;
    const showPointsGrade = () => {
      if (!pointsGrade) return;
      pointsGrade.textContent = stored ? String(gradeOn(stored.value, this.scale)) : "";
      const title = testResultTitle(column, stored);
      if (title) pointsGrade.title = title;
      else pointsGrade.removeAttribute("title");
    };
    const path = `/assessments/${column.id}/results/${encodeURIComponent(row.username)}`;
    saveOnChange(field, {
      check: (text) => readCell(column, text).reason ?? null,
      save: async (text) => {
        const typed = readCell(column, text);
        if (typed.empty) return stored === null ? null : examApi(path, { method: "DELETE" });
        return examApi(path, { method: "PUT", body: typed.body });
      },
      onSaved: (answer, sentText) => {
        if (!answer) return;
        this.refreshMissing();
        const had = stored !== null;
        stored = answer.results[column.id] ?? null;
        // What the column's delete names stays what it holds.
        column.results += Number(stored !== null) - Number(had);
        showCounted(counted, stored);
        showPointsGrade();
        reach?.draw();
        // A participation shortcut shows as the grade it was saved as, unless
        // something else has been typed meanwhile.
        if (participation && stored && field.value === sentText) {
          field.value = cellText(column, stored);
          field.markSaved(field.value);
        }
        show(answer);
      },
    });
    if (mark) {
      // A + or − is set by typing it, replacing what is there: one keystroke
      // is a complete value, so it is saved at once. The minus is shown as −.
      field.addEventListener("keydown", (event) => {
        if (!["+", "-", "−"].includes(event.key)) return;
        event.preventDefault();
        field.value = event.key === "+" ? "+" : "−";
        field.saveNow();
      });
    }
    if (participation) {
      // A shortcut is a complete value in one keystroke, like a + or −: it
      // replaces what is there and is saved at once.
      field.addEventListener("keydown", (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || !(event.key in participationShortcuts)) return;
        event.preventDefault();
        field.value = participationShortcuts[event.key];
        field.saveNow();
      });
    }
    const cell = h(
      "td",
      {
        // A column switched to its typed values shows every row as the marked one (grade-mean-categories D8).
        class: pointsGrade ? `sl-exam-noted-cell sl-exam-points-cell${this.typedColumns?.has(column.id) ? " sl-exam-typed-shown" : ""}` : "sl-exam-noted-cell",
        "data-column": String(column.id),
        ...at,
      },
      field,
      counted,
      pointsGrade
    );
    if (isExam(column)) {
      reach = this.reachControls(course, column, row, {
        stored: () => stored,
        refocus: () => field.focus(),
        saved: (answer) => {
          stored = answer.results[column.id] ?? null;
          reach.draw();
          show(answer);
          this.refreshMissing();
        },
      });
    }
    const note = this.notePopover(course, column, columnIndex, row, rowIndex, noted, cell, field, reach);
    cell.append(note.mark);
    if (reach) cell.append(reach.mark);
    if (pointsGrade) {
      showPointsGrade();
      // Outside the marked row the field is collapsed: a press anywhere else
      // in the cell - on the grade, or an empty cell - moves no focus itself,
      // so the sheet does not shift under the pointer, and the click then
      // focuses the points field, which marks the row and shows it (design D3).
      const own = (event) => event.target === field || note.mark.contains(event.target) || inPopover(event);
      cell.addEventListener("mousedown", (event) => {
        if (!own(event)) event.preventDefault();
      });
      cell.addEventListener("click", (event) => {
        if (!own(event)) field.focus();
      });
    }
    return cell;
  }

  /**
   * What an exam covers for one student, in the popover of their cell
   * (grade-mean-categories D13): the mode and one box per category the course
   * uses, showing what applies to the student, each saved as it changes
   * through the result's own route with its grade - which gives the result a
   * mode and a list of its own -, and the way back to the column's. Without a
   * box ticked nothing is sent. The cell's mark shows while the result
   * differs from its column, and names the mode and the categories. Without
   * a result there is neither. Where the curriculum holds competences, one box
   * per competence says what this student was examined in, the same way
   * (curriculum-competences D7). `refocus()` puts the focus back into the
   * result field. Answers `{ node, mark, draw, holds }`.
   */
  reachControls(course, column, row, { stored, saved, refocus }) {
    const used = course.categoriesInUse;
    const label = { person: displayPerson(row), column: column.name };
    const path = `/assessments/${column.id}/results/${encodeURIComponent(row.username)}`;
    const put = (body) => examApi(path, { method: "PUT", body: { grade: stored().grade, ...body } });
    const mark = h("span", { class: "sl-exam-reach-mark", role: "img", hidden: true });
    const mode = h(
      "select",
      { class: "sl-exam-reach-mode", "aria-label": t("exam.gradebook.examModeFor", label) },
      examModes.map((value) => h("option", { value }, examModeLabels[value]))
    );
    const boxes = used.map((category) => h("input", { type: "checkbox", value: category }));
    const ticked = () => boxes.filter((box) => box.checked).map((box) => box.value);
    // A category the course does not use stays in the list as it is (D10).
    const unused = () => (stored()?.categories ?? []).filter((category) => !used.includes(category));
    const list = h(
      "fieldset",
      { class: "sl-exam-reach-categories", "aria-label": t("exam.gradebook.examCategoriesFor", label) },
      boxes.map((box) => h("label", {}, box, " ", categoryLabels[box.value]))
    );
    const back = button({
      label: t("exam.gradebook.examFollowColumn"),
      class: "sl-exam-reach-back",
      // The button goes with the result's own setting: the focus returns to the result field, which keeps the popover open.
      action: async () => {
        await act(back, this.line, async () => saved(await put({ followColumn: true })));
        refocus();
      },
    });
    // What applies to the student: the result's own competences, or the column's.
    const examined = (result) => result?.competences ?? assessedIds(column);
    const competenceList = this.competences.length > 0 ? competenceBoxes({ competences: this.competences, legend: t("exam.competences.heading"), state: () => ({ checked: false }) }) : null;
    const competenceInputs = competenceList ? [...competenceList.querySelectorAll("input")] : [];
    const examinedNow = () => competenceInputs.filter((box) => box.checked).map((box) => Number(box.value));
    if (competenceList) {
      competenceList.setAttribute("aria-label", t("exam.competences.examinedIn", label));
      saveOnChange(competenceList, { value: () => JSON.stringify(examinedNow()), save: () => put({ competences: examinedNow() }), onSaved: saved });
    }
    const node = h("div", { class: "sl-exam-reach", hidden: true }, h("label", { class: "sl-exam-reach-mode-line" }, h("span", {}, t("exam.gradebook.examMode")), " ", mode), list, competenceList, back);
    saveOnChange(mode, { save: (value) => put({ mode: value }), onSaved: saved });
    saveOnChange(list, {
      value: () => JSON.stringify(ticked()),
      check: () => (ticked().length > 0 ? null : t("exam.gradebook.examNoCategory")),
      save: () => put({ categories: [...ticked(), ...unused()] }),
      onSaved: saved,
    });
    const sameUsed = (a, b) => used.every((category) => a.includes(category) === b.includes(category));
    const draw = () => {
      const result = stored();
      node.hidden = result === null;
      const inOthers = result !== null && competenceList !== null && result.competences !== undefined && this.competences.some(({ id }) => result.competences.includes(id) !== assessedIds(column).includes(id));
      const differs = result !== null && (result.mode !== column.mode || !sameUsed(result.categories, column.categories) || inOthers);
      mark.hidden = !differs;
      if (differs) {
        const reached = t("exam.gradebook.examOwnReach", { ...label, reach: reachText(result.mode, result.categories, used) });
        const names = namesOf(this.competences, examined(result));
        const text = inOthers ? `${reached}\n${names ? t("exam.competences.assesses", { names }) : t("exam.competences.assessesNone")}` : reached;
        mark.title = text;
        mark.setAttribute("aria-label", text);
      }
      if (result === null) return;
      mode.value = result.mode;
      mode.markSaved(result.mode);
      for (const box of boxes) box.checked = result.categories.includes(box.value);
      list.markSaved(JSON.stringify(ticked()));
      for (const box of competenceInputs) box.checked = examined(result).includes(Number(box.value));
      competenceList?.markSaved(JSON.stringify(examinedNow()));
      back.hidden = !result.own && result.competences === undefined;
    };
    draw();
    return { node, mark, draw, holds: () => stored() !== null };
  }

  /**
   * A cell's note (gradebook-dense-sheet D3): its mark, filled while the cell
   * holds a note, with the note as its tooltip, and an outline that offers one
   * otherwise (gradebook-note-hint D1); and its field, which opens in
   * a popover beside the cell - one textarea for the cell that asks for it,
   * made on the first opening, never one per cell. While the result field
   * has the focus the popover shows a note the cell holds, so it is read while
   * the result is entered; the right arrow at the field's end, a click on the
   * mark, and for an online test a click on the cell put the focus into it.
   * The field is saved as it changes, an emptied one removing the note; the
   * mark follows. The popover closes as the focus leaves the cell, and Escape
   * in it goes back to the result field (`arrowKey`). Answers `{ mark, open }`,
   * and the cell carries `open` for the arrow keys as `slOpenNote`.
   *
   * An exam's cell brings `reach` (`reachControls`): its controls stand below
   * the note, and while the cell holds a result the popover opens with the
   * focus, with or without a note (grade-mean-categories D13).
   */
  notePopover(course, column, columnIndex, row, rowIndex, noted, cell, resultField, reach = null) {
    const label = { person: displayPerson(row), column: column.name };
    let text = noted;
    let field = null;
    let shown = null;
    // Escape went back to the result field: that one focus does not open the note again.
    let quiet = false;
    const mark = h("button", {
      type: "button",
      class: "sl-exam-note-mark",
      tabindex: "-1",
    });
    // Filled while the cell holds a note; empty it is the outline that offers one, shown by CSS at the cell pointed at or focused.
    const drawMark = () => {
      mark.toggleAttribute("data-empty", text === null);
      mark.title = text ?? t("exam.gradebook.noteAdd");
      mark.setAttribute("aria-label", text === null ? t("exam.gradebook.noteAddFor", label) : t("exam.gradebook.noteMark", label));
    };
    drawMark();
    const path = `/courses/${course.id}/notes/${encodeURIComponent(String(column.id))}/${encodeURIComponent(row.username)}`;
    const noteField = () => {
      if (field) return field;
      field = h("textarea", {
        class: "sl-exam-note",
        rows: "1",
        "data-part": "note",
        "data-row": String(rowIndex),
        "data-col": String(columnIndex),
        "data-student": row.username,
        "aria-label": t("exam.gradebook.noteFor", label),
      });
      field.value = text ?? "";
      saveOnChange(field, {
        save: (value) => examApi(path, { method: "PUT", body: { text: value } }),
        onSaved: (answer) => {
          const note = answer?.note ?? null;
          const change = Number(note !== null) - Number(text !== null);
          // A project counts the notes of its `+`/`−` columns as its own.
          const project = isMark(column) ? this.columns.find((candidate) => candidate.id === column.projectId) : null;
          for (const counted of [column, project]) if (counted) counted.notes = (counted.notes ?? 0) + change;
          text = note;
          drawMark();
        },
      });
      growNote(field);
      return field;
    };
    const open = ({ focus = false, caret = "end" } = {}) => {
      if (!shown?.open) {
        shown = popover({
          anchor: cell,
          host: cell,
          content: [noteField(), reach?.node ?? null],
          returnFocus: resultField ?? cell,
          leave: true,
          label: t("exam.gradebook.notePopover", label),
          class: "sl-exam-note-popover",
          onClose: (byKey) => {
            quiet = byKey && resultField !== null;
          },
        });
      }
      if (focus) focusNote(field, caret);
      shown.place();
    };
    mark.addEventListener("mousedown", (event) => event.preventDefault());
    mark.addEventListener("click", (event) => {
      event.stopPropagation();
      open({ focus: true });
    });
    // While the result field has the focus the popover is open if the cell holds a note, and closed if not.
    resultField?.addEventListener("focus", () => {
      const holds = (field ? field.value.trim() !== "" : text !== null) || Boolean(reach?.holds());
      if (quiet) quiet = false;
      else if (holds) open();
      else if (shown?.open) shown.close();
    });
    cell.slOpenNote = open;
    return { mark, open };
  }

  /**
   * The arrow keys between result fields (design.md, D9): up and down along a
   * column, left and right along a row - but only with the cursor at the
   * value's end or start, so they still move the cursor inside a value. The
   * focus leaving a field fires its `change`, which saves it. Enter in a result
   * field moves down like the down arrow. The grade cell is no result field:
   * the arrows never reach it.
   *
   * Each cell has a second position, its note field in the popover beside it
   * (gradebook-dense-sheet D3): right from the result opens it, right from it
   * goes to the next column's result, left back the same way. Up and down
   * open the note of the student above or below in the same column, but only
   * from the note's first or last line. Enter in a note is the textarea's
   * own: a new line.
   */
  arrowKey(table, event) {
    const field = event.target;
    const note = field instanceof HTMLTextAreaElement && field.classList.contains("sl-exam-note");
    if (!note && !(field instanceof HTMLInputElement && field.classList.contains("sl-exam-cell"))) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (note && event.key === "Enter") return;
    const key = event.key === "Enter" ? "ArrowDown" : event.key;
    const row = Number(field.dataset.row);
    const col = Number(field.dataset.col);
    const { selectionStart: start, selectionEnd: end, value } = field;
    // A field whose whole text is selected - as it is right after arriving -
    // and a + or − field, which is never edited character by character, stand
    // at both edges.
    const whole = field.classList.contains("sl-exam-mark") || (start === 0 && end === value.length);
    const atEnd = whole || (start === end && end === value.length);
    const atStart = whole || (start === end && start === 0);
    const resultAt = (r, c) => table.querySelector(`input.sl-exam-cell[data-row="${r}"][data-col="${c}"]`);
    const cellAt = (r, c) => table.querySelector(`td[data-cell="${r}:${c}"]`);
    let next = null;
    if (note && (key === "ArrowUp" || key === "ArrowDown")) {
      // Only from the first line up, and from the last line down.
      const edge = key === "ArrowUp" ? whole || !value.slice(0, start).includes("\n") : whole || !value.slice(end).includes("\n");
      if (!edge) return;
      event.preventDefault();
      cellAt(key === "ArrowUp" ? row - 1 : row + 1, col)?.slOpenNote({ focus: true, caret: key === "ArrowUp" ? "end" : "start" });
      return;
    }
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      next = resultAt(key === "ArrowUp" ? row - 1 : row + 1, col);
    } else if (key === "ArrowRight" && atEnd) {
      event.preventDefault();
      if (!note) {
        cellAt(row, col)?.slOpenNote({ focus: true, caret: "end" });
        return;
      }
      next = this.alongRow(table, row, col, 1);
    } else if (key === "ArrowLeft" && atStart) {
      event.preventDefault();
      // From a note back to its own result; an online test's cell has none.
      next = (note ? resultAt(row, col) : null) ?? this.alongRow(table, row, col, -1);
    } else {
      return;
    }
    // At the sheet's edge the focus stays; an Enter there still saves the field.
    if (!next) {
      if (event.key === "Enter") field.saveNow?.();
      return;
    }
    focusField(next);
    next.select();
  }

  /**
   * The result field `step` columns along `row` from `col`, passing over the
   * online tests' columns, which have none; null at the sheet's edge.
   */
  alongRow(table, row, col, step) {
    const columns = Number(table.dataset.columns);
    for (let target = col + step; target >= 0 && target < columns; target += step) {
      const next = table.querySelector(`input.sl-exam-cell[data-row="${row}"][data-col="${target}"]`);
      if (next) return next;
    }
    return null;
  }

  /**
   * The release of a test, short test or homework column in its dialog, an
   * offline test's included (column-grade-release D6): the state and "Release
   * all" or "Take back release", through the column's route. Redrawn in place
   * after either; the sheet loads again as the dialog closes.
   */
  releaseField(course, column, line, onSaved) {
    const field = h("div", { class: "sl-exam-release-field" });
    const draw = (released, releasedAt) =>
      field.replaceChildren(
        releaseLine({
          columnId: column.id,
          released,
          releasedAt,
          line,
          open: !course.year.closed,
          done: (answer) => {
            draw(answer.released, answer.releasedAt);
            onSaved();
          },
        })
      );
    draw(column.released, column.releasedAt);
    return field;
  }

  /**
   * The factor A:B of an offline test's column (offline-test-group-factor
   * D5): a slider from A to B, the middle 1:1, each step raising the group
   * it moves towards by 0.05. The ratio beside it follows while it moves; the
   * factor is saved when it is let go, so a drag is one write. "1:1" puts it
   * back in the middle.
   */
  groupFactorField(column, put, onSaved) {
    const ratio = h("output", { class: "sl-exam-group-factor-ratio" }, ratioText(column.groupFactor));
    const slider = h("input", {
      type: "range",
      min: "-20",
      max: "20",
      step: "1",
      class: "sl-exam-group-factor",
      "aria-label": t("exam.gradebook.groupFactorSlider"),
    });
    slider.value = String(sliderPosition(column.groupFactor));
    const follow = () => {
      const text = ratioText(factorAt(Number(slider.value)));
      ratio.textContent = text;
      slider.setAttribute("aria-valuetext", text);
    };
    follow();
    slider.addEventListener("input", follow);
    saveOnChange(slider, { save: (value) => put({ groupFactor: factorAt(Number(value)) }), onSaved });
    const reset = h(
      "button",
      {
        type: "button",
        class: "sl-exam-action sl-exam-group-factor-reset",
        onclick: () => {
          slider.value = "0";
          follow();
          slider.dispatchEvent(new Event("change"));
        },
      },
      t("exam.gradebook.groupFactorReset")
    );
    const help = helpToggle({ id: "group-factor", title: t("exam.gradebook.groupFactor"), content: t("exam.gradebook.groupFactorHint") });
    return h(
      "div",
      { class: "sl-exam-group-factor-field" },
      h("span", { class: "sl-exam-help-head" }, t("exam.gradebook.groupFactor"), help.button),
      h("span", { class: "sl-exam-group-factor-scale" }, h("span", { "aria-hidden": "true" }, "A"), slider, h("span", { "aria-hidden": "true" }, "B")),
      ratio,
      reset,
      help.body
    );
  }

  /**
   * A column's dialog: its name, date and, where the category has one,
   * maximum. Opened by the `+` of a category (`column` null), it adds a column
   * on submit. Opened by a column's header, it saves each field as it changes
   * and offers to delete the column; closing it after a save reloads the
   * sheet, since a new date may move the column, or out of this semester, and
   * a new maximum recomputes its results.
   *
   * In projects, `project` names the project a new mark column is added to,
   * and a project's own dialog gets its `marks`, which go with it when it is
   * deleted (design D5).
   */
  columnDialog(course, semester, column, category, { project = null, marks = [] } = {}) {
    // An exam's dialog (grade-mean-categories D12): a new one chooses its kind, which is fixed from then on.
    const exam = category === "exams";
    const kindChoice = exam && !column ? h("select", { name: "kind", class: "sl-exam-exam-kind" }, examKinds.map((value) => h("option", { value }, examKindLabels[value]))) : null;
    const kind = column ? column.kind : project ? "projectmark" : exam ? examKinds[0] : addableKinds[category];
    const [from, to] = semesterRange(course.year, semester);
    const line = messageLine();
    let dialog = null;
    let saved = false;
    // A field whose `change` fires as the dialog closes saves after it.
    const afterSave = () => {
      saved = true;
      if (!dialog.open) this.reload();
    };
    const put = (body) => examApi(`/assessments/${column.id}`, { method: "PUT", body });

    // A homework's or project's name that follows its handout stays empty, the name as its placeholder, so saving
    // keeps it following; a new one starts empty and follows (handout-named-bricks D7).
    const followsHandout = kind === "homework" || kind === "project";
    // An offline test's column says `nameFromHandout` too, but shows its stored name here: its test's name is
    // made to follow again in Rename on the test's page (offline-test-named-by-handout D3).
    const emptyName = followsHandout && column?.nameFromHandout;
    const name = h("input", { type: "text", name: "name", value: emptyName ? "" : column?.name ?? "", placeholder: emptyName ? column.name : null });
    const proposed = column ? column.date : defaultDate(course.year, semester);
    // A homework's or project's date is its due date (`DUE_DATE`), so say so.
    const dateLabel = kind === "homework" || kind === "project" ? t("exam.projects.dueDate") : t("exam.gradebook.date");
    // A homework with a handout may leave its due date empty: it then follows the hand-out day, 7 days later,
    // the date it follows as the empty field's text (homework-from-lesson-plan D5).
    const follows = kind === "homework" && column?.handout?.path ? true : false;
    const date = h("sl-date-input", {
      name: "date",
      required: !follows,
      emptiable: follows,
      min: course.year.startsOn,
      max: course.year.endsOn,
      value: follows && column.dueFollows ? "" : proposed,
      placeholder: follows ? displayDate(column.dueFollows ? column.date : followingDue(column.handout.visibleFrom) ?? column.date) : null,
    });
    date.marks = withEvents(null, this.events, t);
    /** The due date field as a homework's answer leaves it: empty while it follows, its date as the field's text. */
    const showDue = (dueFollows, dueDate, visibleFrom) => {
      date.required = false;
      date.setAttribute("emptiable", "");
      date.setAttribute("placeholder", displayDate(dueFollows ? dueDate : followingDue(visibleFrom) ?? dueDate));
      if (dueFollows) date.value = "";
    };
    // Marks and grades have no maximum (design D6), nor has a test on paper's computed column.
    const max =
      ["plusminus", "projectmark", "presentation", "project", ...examKinds].includes(kind) || column?.paper
        ? null
        : h("input", {
            type: "text",
            name: "maxPoints",
            inputmode: "decimal",
            class: "sl-exam-number",
            value: !column || column.maxPoints === null ? "" : numberText(column.maxPoints),
          });
    const title = exam
      ? column
        ? t("exam.gradebook.editExam", { kind: examKindLabels[kind] })
        : t("exam.gradebook.newExam")
      : column
        ? kind === "project"
          ? t("exam.gradebook.editProject", { name: column.name })
          : t("exam.gradebook.editColumn", { category: categoryLabels[category] })
        : project
          ? t("exam.gradebook.newMarkColumn", { project: project.name })
          : kind === "project"
            ? t("exam.gradebook.newProject")
            : t("exam.gradebook.newColumn", { category: categoryLabels[category] });
    const reach = exam ? this.examFields(course, column, put, afterSave) : null;
    const assesses = kind === "projectmark" || this.competences.length === 0 ? null : this.competenceFields(column, put, afterSave);
    // A new homework or project in a bound course offers its assignment (`submission-platform`).
    const option = !column && !project && (kind === "homework" || kind === "project") ? assignmentOption(this.submission, { project: kind === "project" }) : assignmentOption(null);
    const platformLabel = this.submission?.platform?.label;
    // A homework's window by its dates, on a platform that closes assignments (submission-window-by-dates): a new
    // one's while its assignment is ticked, an existing one's while it has one; it follows the date and the hand-out day.
    const windowLine =
      kind === "homework" && (column ? column.assignment?.dates !== undefined : Boolean(option.box && this.submission?.platform?.close)) ? windowDatesLine() : null;
    let handoutDay = column?.handout?.path ? column.handout.visibleFrom ?? null : null;
    let dueDay = column?.date ?? null;
    const drawWindow = () => {
      if (!windowLine) return;
      if (option.box && !option.box.checked) windowLine.show(null);
      else windowLine.draw(handoutDay, dueDay);
    };
    if (windowLine) {
      date.addEventListener("change", () => {
        if (!column) dueDay = (date.value ?? "").slice(0, 10) || null;
        drawWindow();
      });
      option.box?.addEventListener("change", drawWindow);
      if (column) windowLine.show(column.assignment.dates);
      else {
        dueDay = (date.value ?? "").slice(0, 10) || null;
        drawWindow();
      }
    }
    const fields = [
      kindChoice ? formField({ label: t("exam.gradebook.examKind"), field: kindChoice }) : null,
      formField({ label: t("exam.gradebook.name"), hint: followsHandout ? t("exam.gradebook.nameFromHandoutHint") : t("exam.gradebook.nameHint"), field: name }),
      formField({
        label: dateLabel,
        hint: follows ? t("exam.gradebook.dueFollowsHint") : column || proposed < from || proposed > to ? null : `${semesterLabels[semester]}: ${displayDate(from)} – ${displayDate(to)}`,
        field: date,
        // After the grade deadline of its semester: a hint, nothing refused (`calendar-events`).
        beside: deadlineHint(date, this.events, course.year),
      }),
      max ? formField({ label: t("exam.gradebook.maxPoints"), hint: t("exam.gradebook.maxHint"), field: max }) : null,
      ...(reach?.nodes ?? []),
      assesses?.node ?? null,
      // A typed column can show its typed values in every row, until the page is loaded anew (grade-mean-categories D8).
      column && isPointsTest(column) ? this.typedSwitch(column) : null,
      // Only an offline test's column with two handouts has a factor A:B (offline-test-group-factor D5).
      column?.twoHandouts ? this.groupFactorField(column, put, afterSave) : null,
      // The release of a column that has one, below an offline test's factor (column-grade-release D6).
      hasRelease(column) ? this.releaseField(course, column, line, afterSave) : null,
      // A project's handouts and state, and its page (`project-handout`).
      column && kind === "project"
        ? h(
            "p",
            { class: "sl-exam-column-project-line" },
            `${t("exam.projects.handoutCount", { count: column.handouts ?? 0 })} · ${projectStateShort(column.projectState ?? "notStarted")} `,
            linkButton({ label: t("exam.projects.openPage"), href: `/exam/projects/${column.id}`, class: "sl-exam-column-project" })
          )
        : null,
      ...option.nodes,
      !column ? windowLine?.node ?? null : null,
      // The column's assignment: its state, link and Create or Retry (`submission-platform`).
      column
        ? assignmentPanel({
            assessmentId: column.id,
            assignment: column.assignment,
            label: platformLabel,
            readOnly: course.year?.closed,
            onChange: () => {
              saved = true;
            },
          })
        : null,
      column ? windowLine?.node ?? null : null,
      // A homework's handout, its visible-from date and its variables (`homework-handout`).
      column && kind === "homework"
        ? this.homeworkHandoutSection(course, column, (answer) => {
            saved = true;
            if (answer?.nameFromHandout) name.placeholder = answer.columnName;
            // A handout chosen lets the due date follow; a following one moves with the hand-out day.
            if (answer?.path && answer.columnDate) showDue(answer.dueFollows === true, answer.columnDate, answer.visibleFrom);
            handoutDay = answer?.path ? answer.visibleFrom ?? null : null;
            if (answer?.columnDate) dueDay = answer.columnDate;
            drawWindow();
          })
        : null,
    ];
    const cancel = (label, className) => button({ label, class: className, action: () => dialog.close() });
    const open = (body, actions) => {
      dialog = openDialog({ title, body, actions, onClose: () => saved && this.reload() });
    };

    if (column) {
      saveOnChange(name, {
        save: async (value) => {
          const answer = await put({ name: value });
          // Emptied, the name follows the handout and shows as the placeholder; typed, it stands in the field.
          if (followsHandout) name.placeholder = answer?.nameFromHandout ? answer.name : "";
          return answer;
        },
        onSaved: afterSave,
      });
      // The module's date field: it sends `change` only for a valid new date in
      // the school year, and marks anything else at itself.
      saveOnChange(date, {
        check: (value) => (value || date.hasAttribute("emptiable") ? null : t("exam.gradebook.dateMissing")),
        save: async (value) => {
          const answer = await put({ date: value });
          if (answer?.kind === "homework" && date.hasAttribute("emptiable")) showDue(answer.dueFollows === true, answer.date, answer.handout?.visibleFrom ?? null);
          if (answer?.date) dueDay = answer.date;
          if (answer?.assignment?.dates) windowLine?.show(answer.assignment.dates);
          else drawWindow();
          return answer;
        },
        onSaved: afterSave,
      });
      if (max) {
        saveOnChange(max, {
          check: (value) => (value.trim() === "" || !Number.isNaN(parseNumber(value)) ? null : t("exam.gradebook.maxRefused")),
          save: (value) => put({ maxPoints: value.trim() === "" ? null : parseNumber(value) }),
          onSaved: afterSave,
        });
      }
      open(
        [h("div", { class: "sl-exam-column-form" }, fields), line],
        [
          course.year?.closed ? null : saveStatus(),
          // An offline test's column goes with its test, on the test's page; a test on paper's is graded there.
          column.testId
            ? linkButton({ label: t("exam.gradebook.openTestPage"), href: `/exam/tests/${column.testId}`, class: "sl-exam-column-test" })
            : deleteColumnButton({
                course,
                column,
                marks,
                semester,
                line,
                stays: deleteNote(column.assignment, platformLabel),
                done: () => {
                  saved = true;
                  dialog.close();
                },
              }),
          column.paper
            ? linkButton({ label: t("exam.paper.openCorrection"), href: `/exam/tests/${column.testId}#correction`, kind: "primary", class: "sl-exam-column-correction" })
            : null,
          cancel(t("exam.gradebook.close"), "sl-exam-column-close"),
        ]
      );
    } else {
      const submit = button({ label: t("exam.gradebook.addColumn"), kind: "primary", type: "submit", form: "sl-exam-column-new-form" });
      const form = h(
        "form",
        {
          id: "sl-exam-column-new-form",
          onsubmit: (event) => {
            event.preventDefault();
            const maxPoints = max && max.value.trim() !== "" ? parseNumber(max.value) : null;
            if (Number.isNaN(maxPoints)) {
              line.report(t("exam.gradebook.maxIsPoints"), true);
              return;
            }
            // An exam covers at least one category; the dialog says so before any request.
            if (reach && !reach.complete()) {
              line.report(t("exam.gradebook.examNoCategory"), true);
              return;
            }
            act(submit, line, async () => {
              const body = { kind: kindChoice?.value ?? kind, name: name.value, date: date.value, maxPoints, ...option.body(), ...(reach?.body() ?? {}), ...(assesses?.body() ?? {}) };
              if (project) body.projectId = project.id;
              await examApi(`/courses/${course.id}/assessments`, { method: "POST", body });
              saved = true;
              dialog.close();
            });
          },
        },
        fields,
        line
      );
      open(form, [cancel(t("exam.common.cancel"), "sl-exam-column-cancel"), submit]);
    }
    name.focus();
  }

  /**
   * An exam's mode and covered categories in its dialog (grade-mean-categories
   * D12): the mode, and one box per category the course uses - all ticked for
   * a new exam, which counts with. An existing exam saves each as it changes
   * and refuses a list without a box; a new one answers them as `body()` for
   * its creation, with `complete()` saying whether a box is ticked. A
   * category the course does not use stays in the list as it was.
   */
  examFields(course, column, put, afterSave) {
    const used = course.categoriesInUse;
    const covered = column ? column.categories : categories;
    const mode = h("select", { name: "mode", class: "sl-exam-exam-mode" }, examModes.map((value) => h("option", { value, selected: (column?.mode ?? "counts") === value }, examModeLabels[value])));
    const boxes = used.map((category) => h("input", { type: "checkbox", name: "categories", value: category, checked: covered.includes(category) }));
    const ticked = () => boxes.filter((box) => box.checked).map((box) => box.value);
    const unused = covered.filter((category) => !used.includes(category));
    const list = h(
      "fieldset",
      { class: "sl-exam-exam-categories" },
      h("legend", {}, t("exam.gradebook.examCategories")),
      boxes.map((box) => h("label", {}, box, " ", categoryLabels[box.value]))
    );
    if (column) {
      saveOnChange(mode, { save: (value) => put({ mode: value }), onSaved: afterSave });
      saveOnChange(list, {
        value: () => JSON.stringify(ticked()),
        check: () => (ticked().length > 0 ? null : t("exam.gradebook.examNoCategory")),
        save: () => put({ categories: [...ticked(), ...unused] }),
        onSaved: afterSave,
      });
    }
    return {
      nodes: [
        column ? h("p", { class: "sl-exam-exam-kind-line" }, examKindLabels[column.kind]) : null,
        formField({ label: t("exam.gradebook.examMode"), hint: t("exam.gradebook.examModeHint"), field: mode }),
        list,
      ],
      complete: () => ticked().length > 0,
      body: () => ({ mode: mode.value, categories: [...ticked(), ...unused] }),
    };
  }

  /**
   * The group Competences of a column's dialog (curriculum-competences D7): a
   * competence the column takes from the curriculum stands ticked and locked,
   * with the words that it comes from there; every other box is the column's
   * own tick, saved as it changes, the header's hover and the students' marks
   * following in place. A new column answers its boxes as `body()`.
   */
  competenceFields(column, put, afterSave) {
    const inherited = column?.competences?.inherited ?? [];
    const own = () => column?.competences?.own ?? [];
    const node = competenceBoxes({
      competences: this.competences,
      legend: t("exam.competences.heading"),
      state: ({ id }) => ({ checked: own().includes(id), locked: inherited.includes(id), words: inherited.includes(id) ? t("exam.competences.fromCurriculum") : null }),
    });
    node.classList.add("sl-exam-column-competences");
    // An own tick on a competence the curriculum brings as well stays as it is.
    const ticked = () => [...node.querySelectorAll("input")].filter((box) => (box.hasAttribute("data-locked") ? own().includes(Number(box.value)) : box.checked)).map((box) => Number(box.value));
    if (column) {
      saveOnChange(node, {
        value: () => JSON.stringify(ticked()),
        save: () => put({ competences: ticked() }),
        onSaved: (answer) => {
          if (answer?.competences) column.competences = answer.competences;
          for (const head of this.querySelectorAll(`thead th[data-column="${CSS.escape(String(column.id))}"]`)) head.title = columnTitle(column);
          this.refreshMissing();
          // An exam's cells show what follows the column: they are drawn anew once the dialog closes.
          if (isExam(column)) afterSave();
        },
      });
    }
    return { node, body: () => ({ competences: ticked() }) };
  }

  /**
   * The switch of a typed column in its dialog (grade-mean-categories D8):
   * on, every row of that column shows its typed value with the grade beside
   * it, as the marked row does, and the header carries a mark. It changes
   * nothing stored and is not stored itself: the sheet remembers the column
   * while the page stays open. Applied in place, without a reload.
   */
  typedSwitch(column) {
    const box = h("input", { type: "checkbox", role: "switch", class: "sl-exam-show-typed", checked: this.typedColumns.has(column.id), "data-sl-reads": "" });
    box.addEventListener("change", () => this.showTyped(column, box.checked));
    return h("div", { class: "sl-exam-field sl-exam-show-typed-field" }, h("label", {}, box, " ", t("exam.gradebook.showTyped")), h("p", { class: "sl-exam-field-hint" }, t("exam.gradebook.showTypedHint")));
  }

  /** Switches `column` to its typed values or back to its grades, in the sheet as it stands. */
  showTyped(column, on) {
    if (on) this.typedColumns.add(column.id);
    else this.typedColumns.delete(column.id);
    const id = CSS.escape(String(column.id));
    for (const cell of this.querySelectorAll(`tbody td.sl-exam-points-cell[data-column="${id}"]`)) cell.classList.toggle("sl-exam-typed-shown", on);
    for (const head of this.querySelectorAll(`thead th[data-column="${id}"]`)) {
      for (const mark of head.querySelectorAll(".sl-exam-typed-mark")) mark.remove();
      if (on && head.querySelector(".sl-exam-column-edit")) head.append(typedMark());
    }
  }

  /**
   * A homework's handout in its dialog (`homework-handout`, design D7): with
   * none, a button to choose one; with one, its path - red when no file is
   * there any more, flagged when the class can read it already - with Change
   * and Remove, the visible-from date, the variables (the module's read-only,
   * a name without a value in red), and preview, solution and prints, a print
   * disabled with its reason while a value is missing. Each field is saved as
   * it changes, and the section draws itself again from the server's answer.
   */
  homeworkHandoutSection(course, column, onSaved) {
    const section = h("div", { class: "sl-exam-homework-handout" });
    const line = messageLine();
    const readOnly = course.year?.closed === true;
    const put = (body) => examApi(`/columns/${column.id}/handout`, { method: "PUT", body });
    const taken = (answer) => {
      onSaved(answer);
      draw(answer);
    };
    const save = async (body, note = null) => {
      line.report("");
      try {
        const answer = await put(body);
        taken(answer);
        if (note) line.report(note(answer));
      } catch (error) {
        line.report(error.message, true);
      }
    };
    const choose = async () => {
      const path = await pickHandout(course.id);
      if (path !== null) await save({ path }, (answer) => (answer.classReadable ? t("exam.homework.handout.classReadableSet", { path: answer.path }) : ""));
    };
    const help = helpToggle({ id: "homework-handout", title: t("exam.homework.handout.heading"), content: t("exam.homework.handout.note") });
    const draw = (handout) => {
      const base = `/exam/homework/${column.id}/handout`;
      const nodes = [h("div", { class: "sl-exam-help-head" }, h("strong", {}, t("exam.homework.handout.heading")), help.button), help.body];
      if (handout.path === null) {
        nodes.push(h("p", { class: "sl-exam-quiet" }, t("exam.homework.handout.none")));
        if (!readOnly) nodes.push(h("p", {}, h("button", { type: "button", class: "sl-exam-action sl-exam-homework-handout-choose", onclick: choose }, t("exam.homework.handout.choose"))));
      } else {
        nodes.push(
          h(
            "p",
            {},
            h("code", { class: handout.resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken", title: handout.resolves ? null : t("exam.offline.handoutBroken") }, handout.path),
            handout.resolves ? null : h("span", { class: "sl-exam-message" }, ` ${t("exam.offline.handoutBroken")}`),
            handout.classReadable ? h("span", { class: "sl-exam-quiet sl-exam-homework-handout-readable" }, ` (${t("exam.handouts.classReadableShort")})`) : null,
            readOnly
              ? null
              : [
                  " ",
                  h("button", { type: "button", class: "sl-exam-action sl-exam-handout-change", onclick: choose }, t("exam.offline.changeHandout")),
                  " ",
                  h("button", { type: "button", class: "sl-exam-action sl-exam-handout-remove", onclick: () => save({ path: null }) }, t("exam.offline.removeHandout")),
                ]
          )
        );
        const visibleFrom = h("sl-date-input", {
          name: "visibleFrom",
          min: course.year.startsOn,
          max: course.year.endsOn,
          value: handout.visibleFrom ?? "",
          disabled: readOnly,
        });
        visibleFrom.marks = withEvents(null, this.events, t);
        if (!readOnly) saveOnChange(visibleFrom, { save: (value) => put({ visibleFrom: value }), onSaved: taken });
        nodes.push(
          formField({
            label: t("exam.homework.handout.visibleFrom"),
            field: visibleFrom,
            beside: h("span", { class: "sl-exam-quiet sl-exam-homework-handout-state" }, handout.served ? t("exam.homework.handout.served") : handout.visible ? t("exam.homework.handout.notServed") : t("exam.homework.handout.notVisible")),
          })
        );
        nodes.push(this.homeworkVariables(handout, readOnly, { save: (values) => put({ variables: values }), onSaved: taken }));
        if (handout.resolves) {
          const blocked = handout.missing.length > 0;
          const print = (solution) => {
            const label = solution ? t("exam.offline.printSolution") : t("exam.offline.printHandout");
            const className = solution ? "sl-exam-handout-print-solution" : "sl-exam-handout-print";
            return blocked
              ? h("button", { type: "button", class: `sl-exam-action ${className}`, disabled: true, title: `${t("exam.offline.printBlocked")} ${handout.missing.join(", ")}` }, label)
              : linkButton({ label, href: `${base}/${solution ? "solution/" : ""}print`, newWindow: true, class: className });
          };
          nodes.push(
            h(
              "p",
              { class: "sl-exam-homework-handout-views" },
              linkButton({ label: t("exam.offline.previewHandout"), href: `${base}/preview`, newWindow: true, class: "sl-exam-handout-preview" }),
              handout.hasSolution ? [" ", linkButton({ label: t("exam.offline.solutionHandout"), href: `${base}/solution`, newWindow: true, class: "sl-exam-handout-solution" })] : null,
              " ",
              print(false),
              handout.hasSolution ? [" ", print(true)] : null,
              blocked
                ? h(
                    "span",
                    { class: "sl-exam-message sl-exam-handout-print-blocked" },
                    ` ${t("exam.offline.printBlocked")} `,
                    handout.missing.flatMap((name, index) => [index ? ", " : null, h("code", { class: "sl-exam-variable-name is-missing", "data-variable": name }, name)])
                  )
                : null
            )
          );
        }
      }
      nodes.push(line);
      section.replaceChildren(...nodes);
    };
    draw(column.handout ?? { path: null, missing: [], variables: [] });
    return section;
  }

  /** A homework handout's variables: the module's read-only, a field per other name saved as it changes, a name without a value in red. */
  homeworkVariables(handout, readOnly, { save, onSaved }) {
    const notes = {
      CLASS: t("exam.offline.variableClassNote"),
      DATE: t("exam.homework.handout.variableDateNote"),
      DUE_DATE: t("exam.homework.handout.variableDueDateNote"),
      REPO_LINK: t("exam.submission.variableRepoLinkNote"),
    };
    if (handout.variables.length === 0) return h("p", { class: "sl-exam-quiet" }, t("exam.offline.noVariables"));
    const rows = handout.variables.map((variable) => {
      const name = h(
        "code",
        { class: variable.missing ? "sl-exam-variable-name is-missing" : "sl-exam-variable-name", title: variable.missing ? t("exam.offline.variableMissing") : null },
        variable.name
      );
      if (variable.auto) {
        return h("li", { "data-variable": variable.name, "data-auto": "1" }, name, " ", h("span", { class: "sl-exam-variable-auto" }, variable.value ?? ""), " ", h("span", { class: "sl-exam-quiet" }, notes[variable.name] ?? ""));
      }
      const input = h("input", { type: "text", class: "sl-exam-variable-value", name: `variable-${variable.name}`, maxlength: "500", value: variable.value ?? "", disabled: readOnly, "aria-label": variable.name });
      if (!readOnly) saveOnChange(input, { save: (value) => save({ [variable.name]: value }), onSaved });
      return h("li", { "data-variable": variable.name }, h("label", {}, name, " ", input));
    });
    return h("ul", { class: "sl-exam-variables" }, rows);
  }
}

// ------------------------------------------------- one student in a course

class GradebookStudent extends ExamElement {
  async load() {
    return examApi(`/courses/${encodeURIComponent(this.params.course)}/students/${encodeURIComponent(this.params.student)}`);
  }

  render(record) {
    const { course, student } = record;
    const heading = document.querySelector("#markdown-content h1");
    if (heading) {
      // The student's name: the bar names the course (design D6).
      heading.replaceChildren(personLabel(student, { name: displayPerson(student) }));
      // A Matura candidate's name stands out here too (`exam-participant-role`).
      heading.classList.toggle("sl-exam-participant", student.examParticipant === true);
      if (student.examParticipant) heading.append(candidateNote());
    }
    return readOnlyFor(course.year, h(
      "div",
      { class: "sl-exam" },
      this.neighbours(record),
      course.year.closed ? null : h("p", {}, saveStatus()),
      student.leftAt ? h("p", { class: "sl-exam-quiet" }, t("exam.gradebook.leftOn", { date: displayDate(student.leftAt) })) : null,
      // For teachers, in an open year whose curriculum holds competences (curriculum-competences D7).
      record.competences ? recordSection(record.competences, record.legalCompetences) : null,
      ["ws", "ss"].filter((semester) => semester === "ws" || this.holdsSummer(record)).map((semester) => this.semesterSection(record, semester))
    ));
  }

  /**
   * Whether the whole year holds something for the student yet
   * (gradebook-dense-sheet D10): a result or a note dated in the summer, or
   * an override, a private note or feedback on the year. Until then the page
   * shows the winter semester only.
   */
  holdsSummer({ semesters, entries }) {
    const year = semesters.ss ?? {};
    return entries.some((entry) => entry.semester === "ss") || (year.override ?? null) !== null || Boolean(year.privateNote) || Boolean(year.feedback);
  }

  /**
   * The way back to the sheet and to the students before and after in its
   * order, keeping the semester the teacher came from (`gradebook-sheet`).
   */
  neighbours({ course, previous, next }) {
    const semester = this.params.semester;
    const query = semester ? `?semester=${semester}` : "";
    const studentAddress = (neighbour) => `/exam/courses/${course.id}/students/${encodeURIComponent(neighbour.username)}${query}`;
    return h(
      "p",
      { class: "sl-exam-actions sl-exam-student-neighbours" },
      previous ? linkButton({ label: ["← ", personName(previous)], href: studentAddress(previous), class: "sl-exam-student-previous", title: t("exam.gradebook.previousStudent") }) : null,
      linkButton({ label: t("exam.gradebook.backToSheet"), href: `/exam/courses/${course.id}/gradebook${query}`, class: "sl-exam-student-back" }),
      next ? linkButton({ label: [personName(next), " →"], href: studentAddress(next), class: "sl-exam-student-next", title: t("exam.gradebook.nextStudent") }) : null
    );
  }

  semesterSection({ course, student, semesters, entries }, semester) {
    const values = semesters[semester];
    const put = (body) =>
      examApi(`/courses/${course.id}/grades/${encodeURIComponent(student.username)}/${semester}`, { method: "PUT", body });
    const proposalCell = h("td", {}, values.proposal ? proposalText(values.proposal) : t("exam.gradebook.noEntries"));
    const gradeCell = h("td", { class: "sl-exam-grade" });
    const gradeRow = h("tr", {}, h("td", { "data-sticky": "0" }, t("exam.gradebook.actualGrade")), gradeCell);
    const showGrade = (current) => {
      const grade = current.effective === null ? "–" : String(current.effective);
      gradeCell.textContent = current.override !== null ? t("exam.gradebook.overridden", { grade }) : grade;
      setTone(gradeRow, gradeTone(current.effective));
    };
    showGrade(values);

    const override = h(
      "select",
      {},
      h("option", { value: "" }, t("exam.gradebook.noOverride")),
      [1, 2, 3, 4, 5].map((grade) => h("option", { value: String(grade), selected: values.override === grade }, String(grade)))
    );
    saveOnChange(override, {
      save: (value) => put({ override: value ? Number(value) : null }),
      onSaved: (answer) => showGrade(answer.semesters[semester]),
    });
    const text = (kind) => {
      const area = h("textarea", { rows: 3, cols: 60, class: "sl-exam-semester-note", "data-part": kind });
      area.value = values[kind] ?? "";
      saveOnChange(area, { save: (value) => put({ [kind]: value }) });
      return formField({ label: semesterNoteLabels[kind].label(), field: area });
    };

    const own = entries.filter((entry) => entry.semester === semester);
    // A cell holding only a note is listed, but is no result.
    const results = own.filter((entry) => entry.value !== null).length;
    return h(
      "section",
      {},
      h("h2", {}, semesterLabels[semester]),
      scrollingTable(
        h(
          "table",
          { class: "sl-exam-table" },
          h(
            "tbody",
            {},
            course.categoriesInUse.map((category) =>
              h(
                "tr",
                { "data-tone": gradeTone(values.categories[category]?.grade) },
                h("td", { "data-sticky": "0" }, t("exam.gradebook.categoryWeight", { category: categoryLabels[category], weight: course.weights[category] })),
                categoryCell(values.categories[category], new Map(entries.map((entry) => [entry.columnId, entry.name])))
              )
            ),
            semester === "ss"
              ? h("tr", { "data-tone": gradeTone(values.winter?.grade) }, h("td", { "data-sticky": "0" }, t("exam.gradebook.winterShare", { share: course.winterShare })), h("td", {}, winterText(values.winter)))
              : null,
            h("tr", { "data-tone": gradeTone(values.proposal?.grade) }, h("td", { "data-sticky": "0" }, t("exam.gradebook.proposal")), proposalCell),
            gradeRow
          )
        )
      ),
      formField({ label: t("exam.gradebook.teacherOverride"), field: override }),
      text("privateNote"),
      text("feedback"),
      h("h3", {}, t("exam.gradebook.resultsHeading", { count: results })),
      own.length
        ? resultsTable(own, {
            // A teacher's entry of an online test exists only once the attempt is submitted.
            reviewHref: (entry) =>
              `/exam/courses/${course.id}/students/${encodeURIComponent(student.username)}/attempts/${entry.attemptId}`,
          })
        : h("p", { class: "sl-exam-quiet" }, t("exam.gradebook.noSemesterResults")),
      h("p", {}, linkButton({ label: t("exam.gradebook.enterResults"), href: `/exam/courses/${course.id}/gradebook?semester=${semester}`, class: "sl-exam-enter-results" }))
    );
  }
}

/**
 * The entries in the order a results table lists them: as they come, but a
 * project's marks right below the project, indented and noted as not
 * counting. A project without an end grade yet gets a line of its own above
 * its marks (design D6).
 */
function resultRows(entries) {
  const projects = new Set(entries.filter((entry) => entry.kind === "project").map((entry) => entry.columnId));
  const marksOf = (projectId) => entries.filter((entry) => entry.kind === "projectmark" && entry.projectId === projectId);
  const rows = [];
  const placed = new Set();
  for (const entry of entries) {
    if (entry.kind === "projectmark") {
      if (projects.has(entry.projectId) || placed.has(entry.projectId)) continue;
      placed.add(entry.projectId);
      rows.push({ name: entry.projectName, date: null, category: "projects", result: "–", grade: "" });
      rows.push(...marksOf(entry.projectId).map(markRow));
      continue;
    }
    rows.push({ name: entry.name, date: entry.date, category: entry.category ?? examKindLabels[entry.kind] ?? null, result: entryResult(entry), grade: entry.grade === null ? "" : String(entry.grade), cellNote: entry.note ?? null, entry });
    if (entry.kind === "project") rows.push(...marksOf(entry.columnId).map(markRow));
  }
  return rows;
}

/** The link to an online test's review in its result cell, or nothing. */
function reviewLink(row, reviewHref) {
  const href = row.entry?.kind === "online" ? reviewHref(row.entry) : null;
  if (!href) return null;
  return [" ", h("a", { href, class: "sl-exam-review-link", "aria-label": t("exam.review.linkFor", { name: row.name }) }, t("exam.review.link"))];
}

/** A project's mark as a row of the results table. */
function markRow(entry) {
  return { name: entry.name, date: entry.date, note: t("exam.gradebook.projectMarksNote"), result: entryResult(entry), grade: "", mark: true, cellNote: entry.note ?? null };
}

/**
 * Results by column, read-only: the column's name and date, the category, the
 * result and its grade, and the cell's note on a line of its own below,
 * with its line breaks (gradebook-result-notes D7). `reviewHref`, if given,
 * answers the address of an entry's review, or null; the address is linked
 * in the result cell (exam-attempt-review D4).
 */
function resultsTable(entries, { reviewHref = () => null } = {}) {
  return scrollingTable(
    h(
      "table",
      { class: "sl-exam-table sl-exam-entries" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", { "data-sticky": "0" }, t("exam.gradebook.column")),
          h("th", {}, t("exam.gradebook.date")),
          h("th", {}, t("exam.gradebook.category")),
          h("th", {}, t("exam.gradebook.result")),
          h("th", {}, t("exam.gradebook.grade"))
        )
      ),
      h(
        "tbody",
        {},
        resultRows(entries).map((row) => [
          h(
            "tr",
            { class: row.mark ? "sl-exam-project-mark" : null, "data-tone": row.mark ? null : gradeTone(row.grade) },
            h("td", { "data-sticky": "0" }, row.name),
            h("td", {}, displayDate(row.date)),
            row.mark ? h("td", { class: "sl-exam-quiet" }, row.note) : h("td", {}, categoryLabels[row.category] ?? row.category),
            h(
              "td",
              {},
              row.result,
              reviewLink(row, reviewHref),
              row.entry && row.entry.value !== null && (row.entry.weight ?? 100) !== 100
                ? [" ", h("span", { class: "sl-exam-weight-note sl-exam-quiet" }, t("exam.gradebook.weightCounts", { weight: row.entry.weight }))]
                : null
            ),
            h("td", {}, row.grade)
          ),
          row.cellNote
            ? h(
                "tr",
                { class: row.mark ? "sl-exam-result-note-row sl-exam-project-mark" : "sl-exam-result-note-row" },
                h("td", { colspan: "5" }, h("p", { class: "sl-exam-result-note", "aria-label": t("exam.gradebook.note") }, row.cellNote))
              )
            : null,
        ])
      )
    )
  );
}

// ---------------------------------------------------------- grading scale

class ScaleView extends ExamElement {
  /** The scale of the course the page names (mcp-write-tools D5). */
  async load() {
    return examApi(`/courses/${this.params.course}/scale`);
  }

  /**
   * The thresholds of grades 1 to 4, saved together as they change, and only
   * while they form a valid scale; until then the reason stands below them.
   */
  render(scale) {
    const inputs = Object.fromEntries(
      scale
        .filter(({ grade }) => grade < 5)
        .map(({ grade, minPercent }) => [
          grade,
          h("input", { type: "number", min: "0.1", max: "100", step: "0.1", class: "sl-exam-number", value: String(minPercent), "aria-label": t("exam.gradebook.gradeFrom", { grade }) }),
        ])
    );
    const thresholds = () => Object.fromEntries(Object.entries(inputs).map(([grade, input]) => [grade, input.value.trim() === "" ? Number.NaN : Number(input.value)]));
    const table = h(
      "table",
      { class: "sl-exam-table sl-exam-scale" },
      h(
        "tbody",
        {},
        // The scale is the legend of the grade colours, independent of its thresholds.
        Object.entries(inputs).map(([grade, input]) => h("tr", { "data-grade": grade, "data-tone": gradeTone(grade) }, h("td", {}, t("exam.gradebook.gradeFrom", { grade })), h("td", {}, input, " %"))),
        h("tr", { "data-grade": "5", "data-tone": gradeTone(5) }, h("td", {}, t("exam.gradebook.gradeFive")), h("td", {}, t("exam.gradebook.belowThat")))
      )
    );
    // One save for the four fields: their `change` events reach the table.
    saveOnChange(table, {
      value: () => JSON.stringify(thresholds()),
      check: () => scaleProblem(thresholds()),
      save: () => examApi(`/courses/${this.params.course}/scale`, { method: "PUT", body: { thresholds: thresholds() } }),
    });
    return h("div", { class: "sl-exam" }, h("p", {}, saveStatus()), h("p", { class: "sl-exam-quiet" }, t("exam.gradebook.scaleHint")), h("div", {}, table));
  }
}

/** Why `thresholds` do not form a valid scale, as the server would refuse them, or null. */
function scaleProblem(thresholds) {
  const grades = [1, 2, 3, 4];
  for (const grade of grades) {
    const value = thresholds[grade];
    if (!Number.isFinite(value) || value <= 0 || value > 100 || Math.round(value * 10) !== value * 10) {
      return t("exam.errors.gradebook.thresholdRange", { grade });
    }
  }
  const unordered = grades.find((grade) => grade > 1 && thresholds[grade] >= thresholds[grade - 1]);
  return unordered ? t("exam.errors.gradebook.thresholdOrder", { grade: unordered, better: unordered - 1 }) : null;
}

// ----------------------------------------------------- a student's results

class ResultsView extends ExamElement {
  async load() {
    return examApi(`/my/results${this.year ? `?year=${this.year}` : ""}`);
  }

  render({ year, years, courses }) {
    const subject = this.params.subject?.trim().toLowerCase();
    const shown = subject ? courses.filter((course) => course.subject.toLowerCase() === subject) : courses;
    const picker =
      years.length > 1
        ? h(
            "p",
            {},
            h(
              "label",
              {},
              `${t("exam.gradebook.schoolYear")} `,
              h(
                "select",
                {
                  onchange: (event) => {
                    this.year = event.target.value;
                    this.reload();
                  },
                },
                years.map((option) => h("option", { value: String(option.id), selected: option.id === year?.id }, option.name))
              )
            )
          )
        : null;
    if (shown.length === 0) {
      return h("div", { class: "sl-exam sl-exam-results" }, picker, h("p", { class: "sl-exam-quiet" }, t("exam.gradebook.noOwnResults")));
    }
    return h("div", { class: "sl-exam sl-exam-results" }, picker, shown.map((course) => this.course(course)));
  }

  course(course) {
    return h(
      "section",
      { class: "sl-exam-result" },
      h("h3", {}, `${course.subject} – ${displayClass(course.className)}`),
      Object.entries(course.semesters).map(([semester, values]) =>
        h(
          "div",
          { class: "sl-exam-semester", "data-semester": semester },
          h(
            "p",
            {},
            h("strong", {}, `${semesterLabels[semester]}: `),
            values.grade === null
              ? t("exam.gradebook.noGradeYet")
              : h("span", { class: "sl-exam-grade" }, t("exam.gradebook.gradeValue", { grade: values.grade })),
            values.fraction !== null ? ` (${percent(values.fraction)})` : ""
          ),
          h(
            "ul",
            { class: "sl-exam-quiet" },
            values.winter ? h("li", {}, t("exam.gradebook.winterGrade", { grade: winterText(values.winter) })) : null,
            categories
              .filter((category) => values.categories[category])
              .map((category) => h("li", {}, `${categoryLabels[category]}: ${percent(values.categories[category].fraction)}`))
          ),
          values.feedback ? h("p", { class: "sl-exam-feedback" }, values.feedback) : null
        )
      ),
      course.entries.length
        ? resultsTable(course.entries, { reviewHref: (entry) => (entry.reviewOpen ? `/exam/my/attempts/${entry.attemptId}` : null) })
        : h("p", { class: "sl-exam-quiet" }, t("exam.gradebook.noResultsYet"))
    );
  }
}

defineExamElement("gradebook", GradebookView);
defineExamElement("gradebook-student", GradebookStudent);
defineExamElement("scale", ScaleView);
defineExamElement("results", ResultsView);
