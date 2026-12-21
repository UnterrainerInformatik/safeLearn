/**
 * A gradebook project's page for its teachers (`project-handout`,
 * project-handouts design D4, D7, D10):
 *
 * - `project`: the project's name, due date and state with its start and
 *   end (end on a second click) and its planned start; its handouts - each
 *   a group, its path in red when no file is there any more, chosen in the
 *   handout picker, moved up and down, replaced and removed, with preview,
 *   solution page and prints -; its variables, `CLASS`, `DATE` and
 *   `DUE_DATE` read-only and a name without a value in red; the group table,
 *   one control per student and a row tinted by the group, the counts above
 *   it and "Distribute evenly at random" on a second click; and copying the
 *   project into another course.
 *
 * Every change is saved as it is made and the page draws itself again from
 * the project the server answers. The API refuses every session not acting
 * as a teacher; this element only draws what it answers.
 */

import { button, confirmButton, countedAsSaving, defineExamElement, ExamElement, examApi, formField, format, h, helpSection, linkButton, pageHelp, readOnlyFor, refusal, saveOnChange, saveStatus, t } from "./frame.js";
import { icon } from "./icons.js";
import { displayClass, personName } from "./classes.js";
import { pickHandout } from "./handout-picker.js";
import { withEvents } from "./event-marks.js";
import { deadlineHint } from "./deadline-hint.js";
import { handoutPrintControls } from "./tests.js";
import { assignmentPanel, copyAssignmentOption, submissionPlatform, teamsSection, windowDatesLine } from "./submission.js";

/** The course the bar has chosen on this page, or null. */
function barCourse() {
  const value = document.querySelector('.sl-exam-bar select[data-position="course"]')?.value;
  return value ? Number(value) : null;
}

/** A project's state as a line: not started, running since, ended at. */
export function projectStateLabel(project) {
  if (project.state === "running") return t("exam.projects.stateRunningSince", { date: format.date(project.startedAt) });
  if (project.state === "ended") return t("exam.projects.stateEndedAt", { date: format.date(project.endedAt) });
  return t("exam.projects.stateNotStarted");
}

/** The variables of `handout` that the project holds no value for. */
function printMissing(handout, variables) {
  const without = new Set((variables ?? []).filter((variable) => variable.value === null).map((variable) => variable.name));
  return (handout.variables ?? []).filter((name) => without.has(name));
}

class ProjectPage extends ExamElement {
  // `?open=1`: opening the page syncs its group teams first (`submission-groups`, design D3).
  async load() {
    const [project, adapter] = await Promise.all([examApi(`/projects/${this.params.project}?open=1`), submissionPlatform()]);
    this.adapter = adapter;
    return project;
  }

  render(project) {
    this.project = project;
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    return readOnlyFor(
      { name: project.course.yearName, closed: project.course.yearClosed },
      h(
        "div",
        { class: "sl-exam sl-exam-project", "data-state": project.state },
        h(
          "p",
          { class: "sl-exam-quiet sl-exam-project-head" },
          h("a", { href: `/exam/tests?course=${project.course.id}` }, `${displayClass(project.course.className)} ${project.course.subject}`),
          ` (${project.course.yearName}) · ${t("exam.projects.dueLabel", { date: format.date(project.date) })} · `,
          h("span", { class: "sl-exam-project-state" }, projectStateLabel(project))
        ),
        pageHelp({ id: "project", content: [t("exam.projects.explanation"), t("exam.projects.handoutsNote"), t("exam.projects.groupsNote")].map((text) => h("p", {}, text)) }),
        project.course.yearClosed ? null : h("p", {}, saveStatus()),
        this.runSection(project),
        this.message,
        this.notice ?? null,
        this.handoutsSection(project),
        this.variablesSection(project),
        // The project's assignment on the submission platform; a new state redraws REPO_LINK among the variables.
        assignmentPanel({
          assessmentId: project.id,
          assignment: project.assignment,
          readOnly: project.course.yearClosed,
          onChange: () => this.reload(),
          project: { teams: Boolean(this.adapter?.teams), handouts: project.handouts },
        }),
        this.groupsSection(project),
        // The group teams of a group assignment (`submission-groups`).
        teamsSection(project, { platformLabel: this.adapter?.label, readOnly: project.course.yearClosed, onChange: (answer) => this.redraw(answer) }),
        this.copySection(project)
      )
    );
  }

  /** Draws the page again from `project`, keeping a notice for it. */
  redraw(project, notice = null) {
    this.notice = notice;
    this.show(this.render(project));
    this.notice = null;
  }

  /** Sends a change and draws the page from the project it answers; a refusal is shown in the message line. */
  async change(path, { method = "PUT", body } = {}, notice = () => null) {
    try {
      const answer = await examApi(`/projects/${this.project.id}${path}`, { method, body });
      this.redraw(answer, notice(answer));
      return answer;
    } catch (error) {
      this.message.textContent = refusal(error);
      return null;
    }
  }

  /** Start or end, and the planned start. */
  runSection(project) {
    const planned = h("sl-date-input", {
      name: "plannedStart",
      class: "sl-exam-project-planned",
      min: "2000-01-01",
      max: "2100-12-31",
      value: project.plannedStart ?? "",
    });
    // The events the course sees, marked in the grid (`calendar-events`).
    planned.marks = withEvents(null, project.events, t);
    saveOnChange(planned, {
      save: (value) => examApi(`/projects/${project.id}/planned-start`, { method: "PUT", body: { date: value || null } }),
      onSaved: (answer) => {
        if (answer) this.redraw(answer);
      },
    });
    const control =
      project.state === "running"
        ? confirmButton({
            class: "sl-exam-project-end",
            label: t("exam.projects.end"),
            armed: t("exam.projects.endArmed"),
            action: () => this.change("/end", { method: "POST" }),
          })
        : button({
            label: project.state === "ended" ? t("exam.projects.startAgain") : t("exam.projects.start"),
            kind: "primary",
            class: "sl-exam-project-start",
            action: () => this.change("/start", { method: "POST" }),
          });
    return h(
      "div",
      { class: "sl-exam-project-run" },
      h("p", { class: "sl-exam-actions" }, control),
      project.state === "notStarted" ? h("p", { class: "sl-exam-quiet" }, t("exam.projects.startNote")) : null,
      formField({ label: t("exam.projects.plannedStart"), hint: t("exam.projects.plannedStartNote"), field: planned }),
      // The assignment's window by the project's dates (submission-window-by-dates).
      this.windowLine(project)
    );
  }

  /** The window of the project's assignment, on a platform that closes assignments; null otherwise. */
  windowLine(project) {
    if (!project.assignment?.dates) return null;
    const line = windowDatesLine();
    line.show(project.assignment.dates);
    return line.node;
  }

  /**
   * The handouts in their order: each one's group and path - in red when no
   * file is there any more, flagged when the class can read it already -
   * with up, down, Change and Remove, and for a resolving one Preview,
   * Solution where it has one, and its print buttons.
   */
  handoutsSection(project) {
    const base = `/exam/projects/${project.id}`;
    const moved = (answer) => (answer?.moved > 0 ? t("exam.projects.studentsMoved", { count: answer.moved }) : null);
    const readable = (answer) => (answer?.classReadable?.length > 0 ? t("exam.projects.classReadableSet", { paths: answer.classReadable.join(", ") }) : null);
    // With one assignment per group, a new handout gets its own assignment, ticked, with a template (`submission-groups`, D7).
    const perGroup = project.assignment?.kind === "team_per_group" && !project.course.yearClosed;
    const ownBox = perGroup ? h("input", { type: "checkbox", class: "sl-exam-handout-assignment", checked: true }) : null;
    const ownTemplate = perGroup
      ? h("input", { type: "text", class: "sl-exam-handout-template" })
      : null;
    const choose = async (position) => {
      const path = await pickHandout(project.course.id);
      if (path === null) return;
      const own = perGroup ? { assignment: ownBox.checked, ...(ownBox.checked && ownTemplate.value.trim() ? { template: ownTemplate.value.trim() } : {}) } : {};
      if (position === null) await this.change("/handouts", { method: "POST", body: { path, ...own } }, readable);
      else await this.change(`/handouts/${position}`, { body: { path } }, readable);
    };
    const stays = (answer) =>
      [moved(answer), answer?.assignmentSlug ? t("exam.submission.groups.handoutStays", { slug: answer.assignmentSlug, platform: this.adapter?.label ?? "" }) : null].filter(Boolean).join(" ") || null;
    const count = project.handouts.length;
    const rows = project.handouts.map((handout) =>
      h(
        "li",
        { "data-group": String(handout.group), class: handout.resolves ? null : "is-broken" },
        h("strong", { class: "sl-exam-project-group-label", "data-group": String(handout.group) }, `${t("exam.projects.groupLabel", { group: handout.group })} `),
        h(
          "code",
          { class: handout.resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken", title: handout.resolves ? null : t("exam.offline.handoutBroken") },
          handout.path
        ),
        handout.resolves ? null : h("span", { class: "sl-exam-message" }, ` ${t("exam.offline.handoutBroken")}`),
        handout.classReadable ? h("span", { class: "sl-exam-quiet sl-exam-project-readable" }, ` (${t("exam.handouts.classReadableShort")})`) : null,
        " ",
        button({
          label: icon("arrow-up"),
          class: "sl-exam-project-handout-up",
          "aria-label": t("exam.projects.moveUp", { group: handout.group }),
          disabled: handout.position === 1,
          action: () => this.change(`/handouts/${handout.position}/place`, { body: { to: handout.position - 1 } }),
        }),
        button({
          label: icon("arrow-down"),
          class: "sl-exam-project-handout-down",
          "aria-label": t("exam.projects.moveDown", { group: handout.group }),
          disabled: handout.position === count,
          action: () => this.change(`/handouts/${handout.position}/place`, { body: { to: handout.position + 1 } }),
        }),
        " ",
        button({ label: t("exam.offline.changeHandout"), class: "sl-exam-handout-change", action: () => choose(handout.position) }),
        " ",
        button({
          label: t("exam.offline.removeHandout"),
          class: "sl-exam-handout-remove",
          action: () => this.change(`/handouts/${handout.position}`, { method: "DELETE" }, stays),
        }),
        handout.resolves
          ? [
              " ",
              linkButton({ label: t("exam.offline.previewHandout"), href: `${base}/handouts/${handout.position}/preview`, newWindow: true, class: "sl-exam-handout-preview" }),
              handout.hasSolution
                ? [" ", linkButton({ label: t("exam.offline.solutionHandout"), href: `${base}/handouts/${handout.position}/solution`, newWindow: true, class: "sl-exam-handout-solution" })]
                : null,
              " ",
              handoutPrintControls(base, handout, printMissing(handout, project.variables)),
            ]
          : null
      )
    );
    return h(
      "section",
      { class: "sl-exam-project-handouts" },
      h("h2", {}, t("exam.projects.handoutsHeading")),
      rows.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.projects.noHandout")) : h("ol", { class: "sl-exam-handouts" }, rows),
      count < 10
        ? h(
            "p",
            {},
            button({ label: t("exam.projects.addHandout", { group: count + 1 }), class: "sl-exam-handout-add", action: () => choose(null) }),
            perGroup ? [" ", h("label", {}, ownBox, " ", t("exam.submission.groups.handoutOption"))] : null
          )
        : h("p", { class: "sl-exam-quiet" }, t("exam.projects.handoutsFull")),
      count < 10 && perGroup ? formField({ label: t("exam.submission.groups.handoutTemplate"), hint: t("exam.submission.templateHint"), field: ownTemplate }) : null
    );
  }

  /**
   * The handouts' variables: a field per name, in the order the handouts use
   * them, saved when it changes; `CLASS`, `DATE` and `DUE_DATE` read-only.
   */
  variablesSection(project) {
    const notes = { CLASS: t("exam.offline.variableClassNote"), DATE: t("exam.projects.variableDateNote"), DUE_DATE: t("exam.projects.variableDueDateNote"), REPO_LINK: t("exam.submission.variableRepoLinkNote") };
    const rows = project.variables.map((variable) => {
      const name = h(
        "code",
        { class: variable.missing ? "sl-exam-variable-name is-missing" : "sl-exam-variable-name", title: variable.missing ? t("exam.offline.variableMissing") : null },
        variable.name
      );
      if (variable.auto) {
        return h(
          "li",
          { "data-variable": variable.name, "data-auto": "1" },
          name,
          " ",
          h("span", { class: "sl-exam-variable-auto" }, variable.perGroup ? t("exam.submission.groups.perGroupLink") : (variable.value ?? t("exam.projects.variableNoDate"))),
          " ",
          h("span", { class: "sl-exam-quiet" }, notes[variable.name])
        );
      }
      const input = h("input", { type: "text", class: "sl-exam-variable-value", name: `variable-${variable.name}`, maxlength: "500", value: variable.value ?? "", "aria-label": variable.name });
      saveOnChange(input, {
        save: (value) => examApi(`/projects/${project.id}/variables`, { method: "PUT", body: { values: { [variable.name]: value } } }),
        onSaved: (answer) => answer && this.redraw(answer),
      });
      return h("li", { "data-variable": variable.name }, h("label", {}, name, " ", input));
    });
    return h(
      "section",
      { class: "sl-exam-project-variables" },
      helpSection({ id: "project-variables", title: t("exam.offline.variablesHeading"), content: t("exam.projects.variablesNote") }),
      rows.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.offline.noVariables")) : h("ul", { class: "sl-exam-variables" }, rows)
    );
  }

  /**
   * The group table: every student on the roster with a choice of group -
   * none with fewer than two handouts - and a row tinted by the group; the
   * counts above it, and "Distribute evenly at random" on a second click.
   */
  groupsSection(project) {
    const choosing = project.handouts.length >= 2;
    const countNodes = (groups) =>
      groups.flatMap((group, index) => [
        index ? " · " : "",
        h("span", { class: "sl-exam-project-count", "data-group": String(group.group) }, t("exam.projects.groupCount", { group: group.group, count: group.count })),
      ]);
    const counts = h("p", { class: "sl-exam-project-counts" }, countNodes(project.groups));
    const line = h("span", { class: "sl-exam-message", role: "status" });
    const rows = project.students.map((student) => {
      const row = h("tr", { "data-username": student.username, "data-group": String(student.group) }, h("td", {}, personName(student)));
      if (!choosing) {
        row.append(h("td", {}, project.handouts.length === 0 ? "–" : t("exam.projects.groupLabel", { group: 1 })));
        return row;
      }
      const select = h(
        "select",
        { class: "sl-exam-project-group-choice", name: `group-${student.username}`, "aria-label": t("exam.projects.groupOf", { name: personName(student) }) },
        project.handouts.map((handout) => h("option", { value: String(handout.group), selected: handout.group === student.group }, t("exam.projects.groupLabel", { group: handout.group })))
      );
      select.addEventListener("change", async () => {
        line.textContent = "";
        try {
          const from = student.group;
          const answer = await countedAsSaving(examApi(`/projects/${project.id}/groups/${encodeURIComponent(student.username)}`, { method: "PUT", body: { group: Number(select.value) } }));
          row.dataset.group = select.value;
          student.group = Number(select.value);
          this.project = answer;
          counts.replaceChildren(...countNodes(answer.groups));
          // Moving a student of a group assignment moves their team: their old repository keeps their commits (`submission-groups`, D5).
          if (project.teams && from !== student.group) line.textContent = t("exam.submission.groups.moveWarning", { name: personName(student), from, to: student.group });
        } catch (error) {
          select.value = String(student.group);
          line.textContent = refusal(error);
        }
      });
      row.append(h("td", {}, select));
      return row;
    });
    return h(
      "section",
      { class: "sl-exam-project-groups-section" },
      h("h2", {}, t("exam.projects.groupsHeading")),
      project.handouts.length === 0 ? null : counts,
      choosing
        ? h(
            "p",
            { class: "sl-exam-actions" },
            confirmButton({
              class: "sl-exam-project-distribute",
              kind: "default",
              label: t("exam.projects.distribute"),
              armed: t("exam.projects.distributeArmed"),
              action: () => this.change("/groups/distribute", { method: "POST" }),
            }),
            " ",
            line
          )
        : h("p", { class: "sl-exam-quiet" }, project.handouts.length === 0 ? t("exam.projects.groupsNoHandout") : t("exam.projects.groupsOneHandout")),
      project.students.length === 0
        ? h("p", { class: "sl-exam-quiet" }, t("exam.projects.noStudents"))
        : h(
            "table",
            { class: "sl-exam-table sl-exam-project-groups" },
            h("thead", {}, h("tr", {}, h("th", {}, t("exam.projects.columnStudent")), h("th", {}, t("exam.projects.columnGroup")))),
            h("tbody", {}, rows)
          )
    );
  }

  /** "Copy to a course", in every state of the project: opens the form below it with the courses the server offers. */
  copySection(project) {
    const slot = h("div", { class: "sl-exam-project-copy-slot" });
    const open = async () => {
      try {
        const targets = await examApi(`/projects/${project.id}/copy-targets`);
        slot.replaceChildren(copyForm(project, targets, () => slot.replaceChildren()));
      } catch (error) {
        slot.replaceChildren(h("p", { class: "sl-exam-message", role: "status" }, refusal(error)));
      }
    };
    return h(
      "section",
      { class: "sl-exam-project-copy-row", "data-sl-reads": "" },
      h("h2", {}, t("exam.projects.copyHeading")),
      h("p", { class: "sl-exam-quiet" }, t("exam.projects.copyNote")),
      h("p", {}, button({ label: t("exam.projects.copy"), class: "sl-exam-project-copy", "data-sl-reads": "", action: open })),
      slot
    );
  }
}

/**
 * The form that copies `project` into a course (design D10): the target
 * among `targets.years` - preset to the bar's course when it is another one,
 * otherwise to the project's own -, the name and the date, preset to the
 * source's when it lies in the target's year. A course whose projects weigh
 * 0 % is offered but refused, saying so. The copy's page opens after, with
 * its course chosen in the bar.
 */
function copyForm(project, targets, close) {
  const courses = new Map();
  for (const year of targets.years) for (const klass of year.classes) for (const course of klass.courses) courses.set(course.id, { ...course, year });
  if (courses.size === 0) {
    return h("div", { class: "sl-exam-project-copy-form" }, h("p", {}, t("exam.tests.copyNoTargets")), h("p", {}, button({ label: t("exam.tests.cancel"), action: close })));
  }
  const message = h("p", { class: "sl-exam-message", role: "status" });
  const target = h(
    "select",
    { name: "courseId", class: "sl-exam-project-copy-target" },
    targets.years.map((year) =>
      year.classes.map((klass) =>
        h(
          "optgroup",
          { label: `${year.name} · ${displayClass(klass.name)}` },
          klass.courses.map((course) => h("option", { value: String(course.id) }, `${displayClass(klass.name)} ${course.subject}`))
        )
      )
    )
  );
  const chosen = barCourse();
  const preset = chosen !== null && chosen !== project.course.id && courses.has(chosen) ? chosen : courses.has(project.course.id) ? project.course.id : null;
  if (preset !== null) target.value = String(preset);
  const name = h("input", { type: "text", name: "name", value: project.name, maxlength: "100", required: true, class: "sl-exam-project-copy-name" });
  const dateSlot = h("div", {});
  const note = h("span", { class: "sl-exam-message" });
  const submit = h("button", { type: "submit", class: "sl-exam-primary" }, t("exam.tests.copySubmit"));
  let date = null;
  // The date follows the target's year: the source's date when it lies in it, otherwise empty.
  const drawTarget = () => {
    const course = courses.get(Number(target.value));
    const inYear = course && project.date >= course.year.startsOn && project.date <= course.year.endsOn;
    date = h("sl-date-input", {
      name: "date",
      required: true,
      class: "sl-exam-project-copy-date",
      min: course?.year.startsOn ?? "",
      max: course?.year.endsOn ?? "",
      value: inYear ? project.date : "",
    });
    // The events the target course sees, and the hint after its grade deadline (`calendar-events`).
    date.marks = withEvents(null, course?.events, t);
    dateSlot.replaceChildren(formField({ label: t("exam.projects.dueDate"), field: date, beside: course ? deadlineHint(date, course.events, course.year) : null }));
    note.textContent = course && !course.projectsInUse ? t("exam.projects.copyNotInUseNote") : "";
    submit.disabled = !course || !course.projectsInUse;
  };
  target.addEventListener("change", drawTarget);
  drawTarget();
  // A copy into a bound course gets its own assignment, ticked (`submission-platform`).
  const option = copyAssignmentOption();
  target.addEventListener("change", () => option.target(Number(target.value)));
  option.target(Number(target.value));
  return h(
    "form",
    {
      class: "sl-exam-project-copy-form",
      onSubmit: async (event) => {
        event.preventDefault();
        try {
          const copy = await examApi(`/projects/${project.id}/copy`, { method: "POST", body: { courseId: Number(target.value), name: name.value, date: date.value, ...option.body() } });
          // The copy's page has its course chosen in the bar.
          window.location.assign(`/exam/projects/${copy.id}`);
        } catch (error) {
          message.textContent = refusal(error);
        }
      },
    },
    h("h3", {}, t("exam.projects.copyHeading")),
    formField({ label: t("exam.tests.copyTarget"), field: target }),
    formField({ label: t("exam.projects.nameLabel"), field: name }),
    dateSlot,
    note,
    option.nodes,
    h("p", {}, submit, " ", h("button", { type: "button", class: "sl-exam-action", onClick: close }, t("exam.tests.cancel"))),
    message
  );
}

defineExamElement("project", ProjectPage);
