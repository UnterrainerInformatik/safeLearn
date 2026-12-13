/**
 * The submission platform's parts of the module's pages (`submission-platform`,
 * design D10): a course's binding in its settings, the option and template in
 * the creation and copy dialogs, and an assignment's panel - state, link with
 * a copy button, Create and Retry - on a column's dialog, an offline test's
 * page and a project's page.
 *
 * Every part asks `/me` whether the instance has a platform and draws nothing
 * without one, so a page without a platform looks exactly as before.
 */

import { act, messageLine } from "./classes.js";
import { button, examApi, examMe, h, t } from "./frame.js";

/** The instance's platform as `/me` names it (`{ id, label }`), or null. */
export async function submissionPlatform() {
  try {
    return (await examMe()).submission ?? null;
  } catch {
    return null;
  }
}

/** The course's binding (`{ org, classroom }`) and the platform, or null without a platform. */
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
  const org = h("input", { type: "text", name: "org", class: "sl-exam-submission-org", "aria-label": t("exam.submission.bindingOrg"), placeholder: "2627-WMC" });
  const classroom = h("input", { type: "text", name: "classroom", class: "sl-exam-submission-classroom", "aria-label": t("exam.submission.bindingClassroom"), placeholder: "4ahif" });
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
      }),
  });
  show(submission.binding);
  return h(
    "section",
    { class: "sl-exam-submission-binding" },
    h("h2", {}, t("exam.submission.bindingHeading", { platform: platform.label })),
    h("p", { class: "sl-exam-quiet" }, t("exam.submission.bindingHint")),
    current,
    h("p", {}, h("label", {}, `${t("exam.submission.bindingOrg")} `, org), " ", h("label", {}, `${t("exam.submission.bindingClassroom")} `, classroom)),
    h("p", {}, save, " ", remove),
    line
  );
}

// ------------------------------------------------- creating and copying

/**
 * The option of a creation dialog in a bound course: "Create assignment in
 * …", ticked, and the template field (unless `template` is false). Answers
 * `{ nodes, body() }`, `body()` the fields to send; for an unbound course or
 * without a platform no nodes and an empty body.
 */
export function assignmentOption(submission, { template = true, copy = false } = {}) {
  if (!submission?.binding) return { nodes: [], body: () => ({}) };
  const label = submission.platform.label;
  const box = h("input", { type: "checkbox", name: "assignment", class: "sl-exam-submission-option", checked: true });
  const repo = template
    ? h("input", { type: "text", name: "template", class: "sl-exam-submission-template", placeholder: t("exam.submission.templatePlaceholder"), "aria-label": t("exam.submission.templateLabel") })
    : null;
  const repoLine = repo ? h("label", { class: "sl-exam-submission-template-line" }, `${t("exam.submission.templateLabel")} `, repo) : null;
  box.addEventListener("change", () => {
    if (repoLine) repoLine.hidden = !box.checked;
  });
  return {
    nodes: [
      h("label", { class: "sl-exam-submission-option-line" }, box, " ", copy ? t("exam.submission.copyOption", { platform: label }) : t("exam.submission.createOption", { platform: label })),
      repoLine,
    ],
    body: () => (box.checked ? { assignment: true, ...(repo && repo.value.trim() ? { template: repo.value.trim() } : {}) } : { assignment: false }),
    /** Draws the option for another target course: shown and ticked only while it is bound. */
    box,
  };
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

/**
 * The panel of a column's assignment: its state (created, out of date with
 * its reason, failed with its reason), its slug, its accept link with a copy
 * button, and Retry - or, while it has none, Create with the template field.
 * `assignment` as the column, test or project read it; `undefined` (no
 * platform) draws nothing. `onChange(assignment)` is told each new state.
 */
export function assignmentPanel({ assessmentId, assignment, label, readOnly = false, onChange = () => {} }) {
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
        const repo = h("input", { type: "text", class: "sl-exam-submission-template", placeholder: t("exam.submission.templatePlaceholder"), "aria-label": t("exam.submission.templateLabel") });
        const create = button({
          label: t("exam.submission.createButton"),
          class: "sl-exam-submission-create",
          action: () =>
            act(create, line, async () => {
              const answer = await examApi(`/assessments/${assessmentId}/assignment`, { method: "POST", body: repo.value.trim() ? { template: repo.value.trim() } : {} });
              draw(answer.assignment);
              onChange(answer.assignment);
            }),
        });
        parts.push(h("p", {}, h("label", {}, `${t("exam.submission.templateLabel")} `, repo), " ", create));
      }
    } else {
      const state = h("strong", { class: "sl-exam-submission-state", "data-state": current.state }, stateLabels()[current.state] ?? current.state);
      parts.push(
        h(
          "p",
          {},
          state,
          current.slug ? [" · ", `${t("exam.submission.slug")}: `, h("code", { class: "sl-exam-submission-slug" }, current.slug)] : null,
          current.org ? [" · ", `${current.org} / ${current.classroom}`] : null
        )
      );
      if (current.error) parts.push(h("p", { class: "sl-embed-error sl-exam-submission-error" }, current.error.message));
      if (current.acceptLink) parts.push(h("p", {}, `${t("exam.submission.link")}: `, linkWithCopy(current.acceptLink, line)));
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
    panel.replaceChildren(...parts, line);
  };
  draw(assignment);
  return panel;
}

/** The sentence a delete confirmation adds while the column has an assignment with a slug; empty otherwise. */
export function deleteNote(assignment, label) {
  return assignment?.slug ? ` ${t("exam.submission.deleteStays", { slug: assignment.slug, platform: label ?? assignment.label })}` : "";
}
