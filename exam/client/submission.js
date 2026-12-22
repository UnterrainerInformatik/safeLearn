/**
 * The submission platform's parts of the module's pages (`submission-platform`,
 * design D10): a course's binding in its settings, the option and template in
 * the creation and copy dialogs, and an assignment's panel - state, link with
 * a copy button, Create and Retry, and its submission window with the switch
 * (`submission-close`) - on a column's dialog, an offline test's page and a
 * project's page.
 *
 * Every part asks `/me` whether the instance has a platform and draws nothing
 * without one, so a page without a platform looks exactly as before.
 */

import { act, displayPerson, messageLine } from "./classes.js";
import { button, examApi, examMe, format, formField, h, helpSection, openDialog, t } from "./frame.js";

/** The instance's platform as `/me` names it (`{ id, label }`), or null. */
export async function submissionPlatform() {
  try {
    return (await examMe()).submission ?? null;
  } catch {
    return null;
  }
}

/** The course's binding (`{ org, classroom }`) and the platform (`{ id, label, roster }`), or null without a platform. */
export async function courseSubmission(courseId) {
  const adapter = await submissionPlatform();
  if (!adapter) return null;
  const answer = await examApi(`/courses/${courseId}/submission`);
  return { platform: answer.platform, binding: answer.binding };
}

/** Puts `text` on the clipboard and says so in `line`. */
async function copyToClipboard(text, line) {
  try {
    await navigator.clipboard.writeText(text);
    line.report(t("exam.submission.copied"));
  } catch {
    line.report(text);
  }
}

/** The accept link as a link with its copy button. */
export function linkWithCopy(link, line) {
  return h(
    "span",
    { class: "sl-exam-submission-link" },
    h("a", { href: link, target: "_blank", rel: "noopener", class: "sl-exam-submission-accept" }, link),
    " ",
    button({ label: t("exam.submission.copyLink"), class: "sl-exam-submission-copy", action: () => copyToClipboard(link, line) })
  );
}

// ------------------------------------------------------- the course's binding

/**
 * The binding section of a course's settings: org and classroom, saved after
 * the server checked them - its refusal stays at the field -, and removing
 * the binding. Null without a platform.
 */
export async function bindingSection(course) {
  const submission = await courseSubmission(course.id).catch(() => null);
  if (!submission) return null;
  const { platform } = submission;
  const line = messageLine();
  const current = h("p", { class: "sl-exam-submission-binding-current" });
  const org = h("input", { type: "text", name: "org", class: "sl-exam-submission-org" });
  const classroom = h("input", { type: "text", name: "classroom", class: "sl-exam-submission-classroom" });
  const show = (binding) => {
    current.textContent = binding ? t("exam.submission.bindingCurrent", { org: binding.org, classroom: binding.classroom }) : t("exam.submission.bindingNone");
    org.value = binding?.org ?? "";
    classroom.value = binding?.classroom ?? "";
    remove.hidden = !binding;
  };
  const mark = (problems = []) => {
    for (const field of [org, classroom]) {
      const problem = problems.find((candidate) => candidate.field === field.name);
      field.classList.toggle("is-refused", Boolean(problem));
      if (problem) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    }
  };
  const save = button({
    label: t("exam.submission.bindingSave"),
    kind: "primary",
    class: "sl-exam-submission-bind",
    action: () =>
      act(save, line, async () => {
        mark();
        try {
          const answer = await examApi(`/courses/${course.id}/submission`, { method: "PUT", body: { org: org.value, classroom: classroom.value } });
          show(answer.binding);
          submission.binding = answer.binding;
          drawRoster();
          line.report(t("exam.submission.bindingSaved"));
        } catch (error) {
          mark(error.problems ?? []);
          throw error;
        }
      }),
  });
  const remove = button({
    label: t("exam.submission.bindingRemove"),
    class: "sl-exam-submission-unbind",
    action: () =>
      act(remove, line, async () => {
        const answer = await examApi(`/courses/${course.id}/submission`, { method: "DELETE" });
        show(answer.binding);
        submission.binding = answer.binding;
        drawRoster();
      }),
  });
  show(submission.binding);
  // The roster sync of a bound course, below the binding (`submission-roster`).
  const roster = h("div", { class: "sl-exam-roster-sync-holder" });
  const drawRoster = () => {
    roster.replaceChildren();
    if (!submission.binding || !platform.roster) return;
    rosterSyncSection(course, platform)
      .then((section) => section && roster.replaceChildren(section))
      .catch(() => {});
  };
  drawRoster();
  return h(
    "section",
    { class: "sl-exam-submission-binding" },
    h("h2", {}, t("exam.submission.bindingHeading", { platform: platform.label })),
    h("p", { class: "sl-exam-quiet" }, t("exam.submission.bindingHint")),
    current,
    h(
      "div",
      { class: "sl-exam-form" },
      formField({ label: t("exam.submission.bindingOrg"), hint: t("exam.submission.bindingOrgExample"), field: org }),
      formField({ label: t("exam.submission.bindingClassroom"), hint: t("exam.submission.bindingClassroomExample"), field: classroom })
    ),
    h("p", {}, save, " ", remove),
    line,
    roster
  );
}

// ------------------------------------------------- creating and copying

/**
 * The option of a creation dialog in a bound course: "Create assignment in
 * …", ticked, and the template field (unless `template` is false). Answers
 * `{ nodes, body() }`, `body()` the fields to send; for an unbound course or
 * without a platform no nodes and an empty body.
 */
export function assignmentOption(submission, { template = true, copy = false, project = false } = {}) {
  if (!submission?.binding) return { nodes: [], body: () => ({}) };
  // A project's assignment for groups, while the platform keeps teams (`submission-groups`).
  const kind = project && submission.platform.teams ? kindChoice() : null;
  const label = submission.platform.label;
  const box = h("input", { type: "checkbox", name: "assignment", class: "sl-exam-submission-option", checked: true });
  const repo = template
    ? h("input", { type: "text", name: "template", class: "sl-exam-submission-template" })
    : null;
  const repoLine = repo ? formField({ label: t("exam.submission.templateLabel"), hint: t("exam.submission.templateHint"), field: repo, class: "sl-exam-submission-template-line" }) : null;
  const drawTemplate = () => {
    if (repoLine) repoLine.hidden = !box.checked || kind?.value() === "team_per_group";
    if (kind) kind.node.hidden = !box.checked;
  };
  box.addEventListener("change", drawTemplate);
  kind?.node.addEventListener("change", drawTemplate);
  return {
    nodes: [
      h("label", { class: "sl-exam-submission-option-line" }, box, " ", copy ? t("exam.submission.copyOption", { platform: label }) : t("exam.submission.createOption", { platform: label })),
      kind?.node ?? null,
      repoLine,
    ],
    body: () =>
      box.checked
        ? {
            assignment: true,
            ...(kind ? { assignmentKind: kind.value() } : {}),
            ...(repo && repo.value.trim() && kind?.value() !== "team_per_group" ? { template: repo.value.trim() } : {}),
          }
        : { assignment: false },
    /** Draws the option for another target course: shown and ticked only while it is bound. */
    box,
  };
}

/**
 * The choice of a project assignment's kind (`submission-groups`, design D1):
 * individual, groups with one template, groups with one template each.
 * Answers `{ node, value() }`.
 */
export function kindChoice(chosen = "individual") {
  const name = `assignment-kind-${Math.random().toString(36).slice(2)}`;
  const options = [
    ["individual", t("exam.submission.groups.kindIndividual")],
    ["team", t("exam.submission.groups.kindTeam")],
    ["team_per_group", t("exam.submission.groups.kindTeamPerGroup")],
  ];
  const radios = options.map(([value]) => h("input", { type: "radio", name, value, class: "sl-exam-submission-kind", checked: value === chosen }));
  const node = h(
    "fieldset",
    { class: "sl-exam-submission-kind-choice" },
    h("legend", {}, t("exam.submission.groups.kindLabel")),
    options.map(([, text], index) => h("label", { class: "sl-exam-submission-kind-line" }, radios[index], " ", text))
  );
  return { node, value: () => radios.find((radio) => radio.checked)?.value ?? "individual" };
}

/** A kind of assignment as a short word for its panel. */
function kindWord(kind) {
  return { individual: t("exam.submission.groups.kindIndividual"), team: t("exam.submission.groups.kindTeam"), team_per_group: t("exam.submission.groups.kindTeamPerGroup") }[kind] ?? kind;
}

/**
 * The option of a copy dialog, following the chosen target course: shown and
 * ticked while the target is bound, hidden otherwise. `nodes` go into the
 * dialog; `target(courseId)` is called whenever the target changes.
 */
export function copyAssignmentOption() {
  const holder = h("div", { class: "sl-exam-submission-copy-option" });
  let option = assignmentOption(null);
  let asked = 0;
  return {
    nodes: [holder],
    body: () => option.body(),
    target: async (courseId) => {
      const mine = ++asked;
      holder.replaceChildren();
      option = assignmentOption(null);
      if (!courseId) return;
      const submission = await courseSubmission(courseId).catch(() => null);
      if (mine !== asked) return;
      option = assignmentOption(submission, { template: false, copy: true });
      holder.replaceChildren(...option.nodes.filter(Boolean));
    },
  };
}

// ------------------------------------------------------ an assignment's panel

const stateLabels = () => ({
  pending: t("exam.submission.statePending"),
  created: t("exam.submission.stateCreated"),
  stale: t("exam.submission.stateStale"),
  failed: t("exam.submission.stateFailed"),
});

/** The day before `iso` (`YYYY-MM-DD`), calendar only. */
function dayBefore(iso) {
  const day = new Date(`${iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

const isDay = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * The window of a homework's or project's assignment by its dates
 * (submission-window-by-dates): "open for new accepts from … to …", from its
 * creation while it has no hand-out day, or the warning that an empty window
 * keeps it closed - a note, never a refusal. `draw(from, due)` draws it from
 * a hand-out day (or null) and a due date as the fields hold them, `show(dates)`
 * from the server's `{ from, last, empty }`; nothing while there is no due
 * date. Answers `{ node, draw, show }`.
 */
export function windowDatesLine() {
  const node = h("p", { class: "sl-exam-submission-dates", "aria-live": "polite", hidden: true });
  const show = (dates) => {
    if (!dates || !isDay(dates.last)) {
      node.hidden = true;
      node.replaceChildren();
      return;
    }
    node.hidden = false;
    node.dataset.empty = dates.empty ? "true" : "false";
    if (dates.empty) node.replaceChildren(h("span", { class: "sl-exam-message sl-exam-submission-dates-empty", role: "note" }, t("exam.submission.window.empty")));
    else if (isDay(dates.from)) node.replaceChildren(t("exam.submission.window.dates", { from: format.date(dates.from), last: format.date(dates.last) }));
    else node.replaceChildren(t("exam.submission.window.datesFromCreation", { last: format.date(dates.last) }));
  };
  const draw = (from, due) => show(isDay(due) ? { from: isDay(from) ? from : null, last: dayBefore(due), empty: isDay(from) && from >= due } : null);
  return { node, draw, show };
}

/**
 * The submission window of `current` (`submission-close`): open or closed,
 * since when and by whom, what closing means, and the switch. Nothing while
 * the platform does not close assignments (the assignment has no `window`).
 */
function windowPart(current, { assessmentId, readOnly, line, draw, onChange }) {
  const window = current?.window;
  if (!window) return [];
  const state = h(
    "strong",
    { class: "sl-exam-submission-window", "data-window": window.closed ? "closed" : "open" },
    window.closed ? t("exam.submission.window.closed") : t("exam.submission.window.open")
  );
  let since = null;
  if (window.since) {
    const when = format.dateTime(window.since);
    const teacher = window.by ?? "";
    if (window.closed) since = window.byServer ? t("exam.submission.window.closedByServer", { when }) : t("exam.submission.window.closedByTeacher", { when, teacher });
    else since = window.byServer ? t("exam.submission.window.openedByServer", { when }) : t("exam.submission.window.openedByTeacher", { when, teacher });
  }
  const parts = [
    h("p", { class: "sl-exam-submission-window-line" }, state, since ? [" · ", h("span", { class: "sl-exam-submission-window-since" }, since)] : null),
    h("p", { class: "sl-exam-quiet sl-exam-submission-window-note" }, t("exam.submission.window.note")),
  ];
  if (!readOnly) {
    const toggle = button({
      label: window.closed ? t("exam.submission.window.openButton") : t("exam.submission.window.closeButton"),
      class: "sl-exam-submission-window-toggle",
      action: () =>
        act(toggle, line, async () => {
          const answer = await examApi(`/assessments/${assessmentId}/assignment/window`, { method: "PUT", body: { closed: !window.closed } });
          draw(answer.assignment);
          onChange(answer.assignment);
        }),
    });
    parts.push(h("p", {}, toggle));
  }
  return parts;
}

/**
 * The panel of a column's assignment: its state (created, out of date with
 * its reason, failed with its reason), its slug, its accept link with a copy
 * button, its submission window with the switch, and Retry - or, while it
 * has none, Create with the template field.
 * `assignment` as the column, test or project read it; `undefined` (no
 * platform) draws nothing. `onChange(assignment)` is told each new state.
 * `template` is what the Create field starts with, a planned item's.
 */
export function assignmentPanel({ assessmentId, assignment, label, readOnly = false, onChange = () => {}, project = null, template = null }) {
  if (assignment === undefined || assessmentId === null || assessmentId === undefined) return null;
  const panel = h("section", { class: "sl-exam-submission-panel" });
  const line = messageLine();
  // The platform's name: given, from the assignment, or asked of `/me`.
  let name = label ?? assignment?.label ?? null;
  if (!name) {
    submissionPlatform().then((adapter) => {
      name = adapter?.label ?? "";
      const heading = panel.querySelector("h3");
      if (heading) heading.textContent = t("exam.submission.assignmentHeading", { platform: name });
    });
  }
  const draw = (current) => {
    const parts = [h("h3", {}, t("exam.submission.assignmentHeading", { platform: current?.label ?? name ?? "" }))];
    if (!current) {
      parts.push(h("p", { class: "sl-exam-quiet sl-exam-submission-state", "data-state": "none" }, t("exam.submission.stateNone")));
      if (!readOnly) {
        const repo = h("input", { type: "text", class: "sl-exam-submission-template", value: template ?? "" });
        // A project's kind, while the platform keeps teams; for one assignment per group a template per handout.
        const kind = project?.teams ? kindChoice(project.kind ?? "individual") : null;
        const perHandout = (project?.handouts ?? []).map((handout) => ({
          position: handout.position,
          input: h("input", { type: "text", class: "sl-exam-submission-handout-template", "data-group": String(handout.group) }),
          group: handout.group,
        }));
        const repoLine = formField({ label: t("exam.submission.templateLabel"), hint: t("exam.submission.templateHint"), field: repo });
        const handoutLines = h(
          "ul",
          { class: "sl-exam-submission-handout-templates" },
          perHandout.map((entry) => h("li", {}, formField({ label: `${t("exam.submission.groups.groupName", { n: entry.group })}: ${t("exam.submission.groups.handoutTemplate")}`, hint: t("exam.submission.templateHint"), field: entry.input })))
        );
        const drawKind = () => {
          const perGroup = kind?.value() === "team_per_group";
          repoLine.hidden = perGroup;
          handoutLines.hidden = !perGroup;
        };
        kind?.node.addEventListener("change", drawKind);
        drawKind();
        const create = button({
          label: t("exam.submission.createButton"),
          class: "sl-exam-submission-create",
          action: () =>
            act(create, line, async () => {
              const body = {};
              const chosen = kind?.value();
              if (chosen) body.kind = chosen;
              if (chosen === "team_per_group") {
                const templates = Object.fromEntries(perHandout.filter((entry) => entry.input.value.trim()).map((entry) => [String(entry.position), entry.input.value.trim()]));
                if (Object.keys(templates).length > 0) body.templates = templates;
              } else if (repo.value.trim()) body.template = repo.value.trim();
              const answer = await examApi(`/assessments/${assessmentId}/assignment`, { method: "POST", body });
              draw(answer.assignment);
              onChange(answer.assignment);
            }),
        });
        if (kind) parts.push(kind.node);
        parts.push(repoLine, kind ? handoutLines : null, h("p", {}, create));
      }
    } else {
      // One assignment per group with none made yet: they come with the handouts (`submission-groups`, D7).
      const state = current.state
        ? h("strong", { class: "sl-exam-submission-state", "data-state": current.state }, stateLabels()[current.state] ?? current.state)
        : h("span", { class: "sl-exam-quiet sl-exam-submission-state", "data-state": "perGroupEmpty" }, t("exam.submission.groups.perGroupEmpty", { platform: current.label ?? name ?? "" }));
      parts.push(
        h(
          "p",
          {},
          state,
          current.slug ? [" · ", `${t("exam.submission.slug")}: `, h("code", { class: "sl-exam-submission-slug" }, current.slug)] : null,
          current.org ? [" · ", `${current.org} / ${current.classroom}`] : null
        )
      );
      if (current.kind && current.kind !== "individual") {
        parts.push(h("p", { class: "sl-exam-quiet sl-exam-submission-kind-shown", "data-kind": current.kind }, `${t("exam.submission.groups.kindShown", { kind: kindWord(current.kind) })} ${t("exam.submission.groups.kindFixed")}`));
      }
      if (current.error) parts.push(h("p", { class: "sl-embed-error sl-exam-submission-error" }, current.error.message));
      if (current.acceptLink) parts.push(h("p", {}, `${t("exam.submission.link")}: `, linkWithCopy(current.acceptLink, line)));
      if (Array.isArray(current.groups)) parts.push(perGroupList(current.groups, { assessmentId, readOnly, line, draw, onChange }));
      parts.push(...windowPart(current, { assessmentId, readOnly, line, draw, onChange }));
      if (!readOnly && current.state !== "created") {
        const retry = button({
          label: t("exam.submission.retryButton"),
          class: "sl-exam-submission-retry",
          action: () =>
            act(retry, line, async () => {
              const answer = await examApi(`/assessments/${assessmentId}/assignment/retry`, { method: "POST" });
              draw(answer.assignment);
              onChange(answer.assignment);
            }),
        });
        parts.push(h("p", {}, retry));
      }
    }
    // DOM's replaceChildren writes a null as the text "null": only nodes go in.
    panel.replaceChildren(...parts.filter(Boolean), line);
  };
  draw(assignment);
  return panel;
}

/**
 * One assignment per group (`submission-groups`, design D7): each handout's
 * group with its own state, slug and accept link, or - without one yet -
 * Create with its template field.
 */
function perGroupList(groups, { assessmentId, readOnly, line, draw, onChange }) {
  return h(
    "ul",
    { class: "sl-exam-submission-groups" },
    groups.map((group) => {
      const name = t("exam.submission.groups.groupName", { n: group.group });
      if (!group.state) {
        if (readOnly) return h("li", { "data-group": String(group.group) }, `${name}: `, t("exam.submission.stateNone"));
        const repo = h("input", { type: "text", class: "sl-exam-submission-handout-template" });
        const create = button({
          label: t("exam.submission.groups.handoutCreate"),
          class: "sl-exam-submission-handout-create",
          action: () =>
            act(create, line, async () => {
              const answer = await examApi(`/projects/${assessmentId}/handouts/${group.group}/assignment`, { method: "POST", body: repo.value.trim() ? { template: repo.value.trim() } : {} });
              draw(answer.assignment);
              onChange(answer.assignment);
            }),
        });
        return h("li", { "data-group": String(group.group) }, formField({ label: `${name}: ${t("exam.submission.groups.handoutTemplate")}`, hint: t("exam.submission.templateHint"), field: repo, beside: create }));
      }
      return h(
        "li",
        { "data-group": String(group.group), "data-state": group.state },
        h("strong", {}, `${name}: `),
        h("span", { class: "sl-exam-submission-state", "data-state": group.state }, stateLabels()[group.state] ?? group.state),
        group.slug ? [" · ", h("code", { class: "sl-exam-submission-slug" }, group.slug)] : null,
        group.acceptLink ? [" · ", linkWithCopy(group.acceptLink, line)] : null,
        group.error ? h("span", { class: "sl-embed-error sl-exam-submission-error" }, ` ${group.error.message}`) : null
      );
    })
  );
}

// ---------------------------------------------------------- the group teams

/**
 * A project's group teams (`submission-groups`, design D3-D6): per group its
 * team with its state, the students on it and those waiting for a GitHub
 * account, logins not managed by safeLearn, logins set back after a change
 * in the platform; the kept teams of removed handouts; and Sync again.
 * Null while the project has no group assignment.
 */
export function teamsSection(project, { platformLabel, readOnly, onChange }) {
  const teams = project.teams;
  if (!teams) return null;
  const line = messageLine();
  const labels = { created: t("exam.submission.groups.stateCreated"), stale: t("exam.submission.groups.stateStale"), failed: t("exam.submission.groups.stateFailed") };
  const rows = teams.groups.map((group) => {
    const parts = [h("strong", {}, `${t("exam.submission.groups.groupName", { n: group.group })}: `)];
    if (!group.team) parts.push(h("span", { class: "sl-exam-quiet" }, t("exam.submission.groups.noTeam")));
    else {
      parts.push(
        h("span", { class: "sl-exam-team-state", "data-state": group.team.state }, labels[group.team.state] ?? group.team.state),
        group.team.slug ? [" · ", h("code", { class: "sl-exam-team-slug" }, group.team.slug)] : null,
        " · ",
        h("span", { class: "sl-exam-team-count" }, t("exam.submission.groups.onTeam", { count: group.onTeam.length }))
      );
      if (group.team.error) parts.push(h("div", { class: "sl-embed-error sl-exam-team-error" }, group.team.error.message));
      if (group.team.notManaged?.length) parts.push(h("div", { class: "sl-exam-quiet sl-exam-team-unmanaged" }, t("exam.submission.groups.notManaged", { logins: group.team.notManaged.join(", ") })));
      if (group.team.drift?.length) parts.push(h("div", { class: "sl-exam-quiet sl-exam-team-drift" }, t("exam.submission.groups.drift", { platform: platformLabel ?? "", logins: group.team.drift.join(", ") })));
    }
    if (group.waiting.length) parts.push(h("div", { class: "sl-exam-quiet sl-exam-team-waiting" }, t("exam.submission.groups.waiting", { count: group.waiting.length, names: group.waiting.join(", ") })));
    return h("li", { "data-group": String(group.group) }, parts);
  });
  const failed = teams.groups.some((group) => group.team && group.team.state !== "created") || (project.assignment?.state && project.assignment.state !== "created");
  const retry =
    !readOnly && failed
      ? button({
          label: t("exam.submission.groups.retry"),
          class: "sl-exam-team-retry",
          action: () =>
            act(retry, line, async () => {
              const answer = await examApi(`/projects/${project.id}/teams/retry`, { method: "POST" });
              onChange(answer);
            }),
        })
      : null;
  return h(
    "section",
    { class: "sl-exam-project-teams" },
    helpSection({ id: "group-teams", title: t("exam.submission.groups.heading"), content: t("exam.submission.groups.note") }),
    h("ul", { class: "sl-exam-teams" }, rows),
    teams.orphans?.length ? h("p", { class: "sl-exam-quiet sl-exam-team-orphans" }, t("exam.submission.groups.orphans", { slugs: teams.orphans.map((team) => team.slug).join(", ") })) : null,
    retry ? h("p", {}, retry) : null,
    line
  );
}

/** The sentence a delete confirmation adds while the column has an assignment with a slug; empty otherwise. */
export function deleteNote(assignment, label) {
  return assignment?.slug ? t("exam.submission.deleteStays", { slug: assignment.slug, platform: label ?? assignment.label }) : "";
}

// ------------------------------------------------------- the roster sync

/** A student's sync state as a short word: linked (with the login), invited, expired, not in the classroom. */
export function studentSyncState(entry) {
  if (!entry) return t("exam.submission.roster.stateUnknown");
  if (entry.state === "linked") return t("exam.submission.roster.stateLinked", { login: entry.login || "?" });
  const words = {
    invited: () => t("exam.submission.roster.stateInvited"),
    expired: () => t("exam.submission.roster.stateExpired"),
    missing: () => t("exam.submission.roster.stateMissing"),
  };
  return (words[entry.state] ?? words.missing)();
}

/** The course's sync state (`syncState`), or null without the roster capability or a binding. */
export async function rosterSyncState(courseId, { open = false } = {}) {
  const adapter = await submissionPlatform();
  if (!adapter?.roster) return null;
  try {
    return await examApi(`/courses/${courseId}/submission/roster${open ? "?open=1" : ""}`);
  } catch {
    return null;
  }
}

/** When and how the course last synced, as a sentence. */
function lastRunLine(state) {
  if (!state.lastRunAt) return t("exam.submission.roster.neverRun");
  const when = format.dateTime(state.lastRunAt);
  if (state.lastRunKind === "auto") return t("exam.submission.roster.lastRunAuto", { when });
  if (state.lastRunKind === "preview") return t("exam.submission.roster.lastRunPreview", { when });
  return t("exam.submission.roster.lastRunManual", { when });
}

/** The counts of the panel, each a word with its number. */
const countWords = {
  linked: (count) => t("exam.submission.roster.countLinked", { count }),
  invited: (count) => t("exam.submission.roster.countInvited", { count }),
  expired: (count) => t("exam.submission.roster.countExpired", { count }),
  missing: (count) => t("exam.submission.roster.countMissing", { count }),
  waiting: (count) => t("exam.submission.roster.countWaiting", { count }),
};

/** The plan's groups: their headings, what they mean, and what applying did. */
const groupWords = {
  link: { heading: (count) => t("exam.submission.roster.groupLink", { count }), hint: () => t("exam.submission.roster.groupLinkHint"), applied: (count) => t("exam.submission.roster.appliedLink", { count }) },
  invite: { heading: (count) => t("exam.submission.roster.groupInvite", { count }), hint: () => t("exam.submission.roster.groupInviteHint"), applied: (count) => t("exam.submission.roster.appliedInvite", { count }) },
  fillIn: { heading: (count) => t("exam.submission.roster.groupFillIn", { count }), hint: () => t("exam.submission.roster.groupFillInHint"), applied: (count) => t("exam.submission.roster.appliedFillIn", { count }) },
  accepted: { heading: (count) => t("exam.submission.roster.groupAccepted", { count }), hint: () => t("exam.submission.roster.groupAcceptedHint"), applied: (count) => t("exam.submission.roster.appliedAccepted", { count }) },
  resend: { heading: (count) => t("exam.submission.roster.groupResend", { count }), hint: () => t("exam.submission.roster.groupResendHint"), applied: (count) => t("exam.submission.roster.appliedResend", { count }) },
  needsYou: { heading: (count) => t("exam.submission.roster.groupNeedsYou", { count }), hint: () => t("exam.submission.roster.groupNeedsYouHint") },
  left: { heading: (count) => t("exam.submission.roster.groupLeft", { count }), hint: () => t("exam.submission.roster.groupLeftHint") },
};

/** The fields a fill-in writes. */
const fieldWords = {
  first_name: () => t("exam.submission.roster.fieldFirstName"),
  last_name: () => t("exam.submission.roster.fieldLastName"),
  email: () => t("exam.submission.roster.fieldEmail"),
};

/** Why a row waits for the teacher. */
const reasonWords = {
  ambiguous: (params) => t("exam.submission.roster.reasonAmbiguous", params),
  noMatch: (params) => t("exam.submission.roster.reasonNoMatch", params),
  claimedTwice: (params) => t("exam.submission.roster.reasonClaimedTwice", params),
  duplicate: (params) => t("exam.submission.roster.reasonDuplicate", params),
  noSchoolEmail: (params) => t("exam.submission.roster.reasonNoSchoolEmail", params),
  pendingUnmatched: (params) => t("exam.submission.roster.reasonPendingUnmatched", params),
  noAccount: (params) => t("exam.submission.roster.reasonNoAccount", params),
};

/**
 * The roster sync's section below a bound course's binding (`submission-roster`,
 * design D8): the last run and whether the server syncs by itself, the counts,
 * the last error with Retry, the note that invitations come from the
 * instance's account, and "Sync with …", which opens the plan. Opening it
 * starts an automatic run when one is due. Null without the capability.
 */
export async function rosterSyncSection(course, platform) {
  const initial = await rosterSyncState(course.id, { open: true });
  if (!initial) return null;
  const section = h("section", { class: "sl-exam-roster-sync" });
  const line = messageLine();
  const draw = (state) => {
    const counts = state.counts;
    const parts = [
      h("h3", {}, t("exam.submission.roster.heading", { platform: platform.label })),
      h("p", { class: "sl-exam-quiet" }, t("exam.submission.roster.hint", { platform: platform.label })),
      h("p", { class: "sl-exam-roster-sync-last" }, lastRunLine(state), " ", state.automatic ? t("exam.submission.roster.automatic") : t("exam.submission.roster.notAutomatic")),
    ];
    if (counts) {
      parts.push(
        h(
          "ul",
          { class: "sl-exam-roster-sync-counts" },
          Object.entries(countWords).map(([key, word]) => h("li", { "data-count": key }, word(key === "waiting" ? state.waiting : (counts[key] ?? 0))))
        )
      );
    }
    if (state.error) {
      const retry = button({
        label: t("exam.submission.retryButton"),
        class: "sl-exam-roster-sync-retry",
        action: () =>
          act(retry, line, async () => {
            draw(await examApi(`/courses/${course.id}/submission/roster/retry`, { method: "POST" }));
          }),
      });
      parts.push(h("p", { class: "sl-embed-error sl-exam-roster-sync-error" }, state.error.message ?? state.error.key, " ", retry));
    }
    const sync = button({
      label: t("exam.submission.roster.syncButton", { platform: platform.label }),
      kind: "primary",
      class: "sl-exam-roster-sync-open",
      action: () => openRosterPlan(course, platform, draw),
    });
    parts.push(h("p", { class: "sl-exam-quiet" }, t("exam.submission.roster.botNote", { platform: platform.label })), h("p", {}, sync));
    section.replaceChildren(...parts, line);
  };
  draw(initial);
  return section;
}

/** The students of a plan by username, for names in its lines. */
function nameOf(plan, username) {
  const student = plan.students.find((candidate) => candidate.username === username);
  return student ? displayPerson(student) : username ?? "";
}

/** A classroom row as one line: names, e-mail, login, whichever it has. */
function rowText(row) {
  if (!row) return "";
  const name = [row.lastName, row.firstName].filter(Boolean).join(" ");
  return [name, row.email, row.login ? `@${row.login}` : ""].filter(Boolean).join(" · ") || "—";
}

/** The text of a plan line in its group. */
function lineText(plan, group, item) {
  const student = nameOf(plan, item.username);
  switch (group) {
    case "link":
      return item.via === "name" ? t("exam.submission.roster.lineLinkName", { student, row: rowText(item.row) }) : t("exam.submission.roster.lineLinkEmail", { student, row: rowText(item.row) });
    case "invite":
      return item.rowExists ? t("exam.submission.roster.lineInviteAgain", { student, email: item.email }) : t("exam.submission.roster.lineInvite", { student, email: item.email });
    case "fillIn":
      return t("exam.submission.roster.lineFillIn", {
        student,
        changes: Object.entries(item.after ?? {})
          .map(([field, value]) => `${fieldWords[field]?.() ?? field}: ${value}`)
          .join(", "),
      });
    case "accepted":
      return t("exam.submission.roster.lineAccepted", { student: student || rowText(item.row), login: item.after?.login ?? "" });
    case "resend":
      return t("exam.submission.roster.lineResend", { student, email: item.email });
    case "needsYou":
      return (reasonWords[item.reason] ?? reasonWords.noMatch)({
        row: rowText(item.row),
        student,
        candidates: (item.candidates ?? []).map((username) => nameOf(plan, username)).join(", "),
        login: item.linkedLogin ?? "",
      });
    case "left":
      return t("exam.submission.roster.lineLeft", { student, row: rowText(item.row) });
    default:
      return item.id;
  }
}

/**
 * The plan of a course as a modal dialog: each group with its lines - the
 * lines of the first five ticked, "Needs you" with a picker of the course's
 * students where a pick can link the row, "No longer in the roster" without
 * any action - and Apply, which answers with what was done. `onState(state)`
 * gets the course's state afterwards.
 */
export async function openRosterPlan(course, platform, onState = () => {}) {
  const body = h("div", { class: "sl-exam-roster-plan-body" }, h("p", { role: "status" }, t("exam.submission.roster.loading")));
  const close = button({ label: t("exam.submission.roster.close"), class: "sl-exam-roster-plan-close", action: () => dialog.close() });
  const dialog = openDialog({ title: t("exam.submission.roster.planHeading", { platform: platform.label }), class: "sl-exam-roster-plan", scrolls: true, body, actions: close });
  let plan;
  try {
    plan = await examApi(`/courses/${course.id}/submission/roster/plan`, { method: "POST" });
  } catch (error) {
    body.replaceChildren(h("p", { class: "sl-embed-error", role: "alert" }, error.message));
    return dialog;
  }
  const boxes = new Map();
  const pickers = new Map();
  const line = messageLine();
  const sections = [];
  for (const [group, items] of Object.entries(plan.groups)) {
    if (items.length === 0) continue;
    const actionable = !["needsYou", "left"].includes(group);
    const list = h(
      "ul",
      { class: "sl-exam-roster-plan-lines", "data-group": group },
      items.map((item) => {
        const text = lineText(plan, group, item);
        if (actionable) {
          const box = h("input", { type: "checkbox", checked: true, "data-line": item.id });
          boxes.set(item.id, box);
          return h("li", {}, h("label", {}, box, " ", text));
        }
        if (group === "needsYou" && item.pickable) {
          const options = [h("option", { value: "" }, t("exam.submission.roster.leaveAsIs"))];
          const candidates = new Set(item.candidates ?? []);
          for (const student of [...plan.students].sort((a, b) => Number(candidates.has(b.username)) - Number(candidates.has(a.username)))) {
            options.push(h("option", { value: student.username }, displayPerson(student)));
          }
          const picker = h("select", { "data-line": item.id, "aria-label": t("exam.submission.roster.pickLabel") }, ...options);
          pickers.set(item.id, picker);
          return h("li", {}, text, " ", picker);
        }
        return h("li", {}, text);
      })
    );
    sections.push(h("section", { "data-group": group }, h("h3", {}, groupWords[group].heading(items.length)), h("p", { class: "sl-exam-quiet" }, groupWords[group].hint()), list));
  }
  if (sections.length === 0) sections.push(h("p", { class: "sl-exam-roster-plan-empty" }, t("exam.submission.roster.nothingToDo")));
  const apply = button({
    label: t("exam.submission.roster.apply"),
    kind: "primary",
    class: "sl-exam-roster-plan-apply",
    action: () =>
      act(apply, line, async () => {
        const untick = [...boxes].filter(([, box]) => !box.checked).map(([id]) => id);
        const picks = Object.fromEntries([...pickers].filter(([, picker]) => picker.value).map(([id, picker]) => [id, picker.value]));
        const outcome = await examApi(`/courses/${course.id}/submission/roster/apply`, { method: "POST", body: { planId: plan.planId, untick, picks } });
        onState(outcome.state);
        const done = Object.entries(outcome.applied)
          .filter(([group, count]) => count > 0 && groupWords[group]?.applied)
          .map(([group, count]) => groupWords[group].applied(count));
        const summary = [
          h("p", { class: "sl-exam-roster-plan-result" }, done.length ? done.join(" · ") : t("exam.submission.roster.appliedNothing")),
          outcome.changed.length ? h("p", { class: "sl-embed-error" }, t("exam.submission.roster.changedSince", { count: outcome.changed.length })) : null,
          ...outcome.failed.map((failure) => h("p", { class: "sl-embed-error" }, t("exam.submission.roster.inviteFailed", { student: nameOf(plan, failure.username), reason: failure.error?.message ?? failure.error?.key ?? "" }))),
        ];
        body.replaceChildren(...summary.filter(Boolean));
        apply.remove();
        dialog.dataset.applied = "1";
      }),
  });
  // DOM's replaceChildren writes a null as the text "null": only nodes go in.
  body.replaceChildren(
    ...[
      plan.archived ? h("p", { class: "sl-embed-error" }, t("exam.submission.roster.archived")) : null,
      ...sections,
      line,
    ].filter(Boolean)
  );
  if (!plan.archived) close.after(apply);
  dialog.dataset.ready = "1";
  return dialog;
}
