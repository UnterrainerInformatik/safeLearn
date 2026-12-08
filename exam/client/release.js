/**
 * The release of an offline test (`offline-test`, offline-test-grade-release
 * design D4-D6): the state line and its buttons, shared by the sheet's column
 * dialog, the test's page and the correction table of a test on paper.
 *
 * "Release all" releases every result of the test in one click; "Take back
 * release" asks by a second click, since results students have seen
 * disappear from their view. There is no release of one student or one
 * group. Both talk to `PUT`/`DELETE /tests/:id/release`, which answers the
 * test as its page reads it.
 */

import { act } from "./classes.js";
import { confirmButton, examApi, format, h, t } from "./frame.js";

/** "Not released" or "Released on 03.12.2026, 14:05", in the reader's format. */
export function releaseStateText(released, releasedAt) {
  if (!released) return t("exam.offline.releaseNot");
  return releasedAt ? t("exam.offline.releasedOn", { time: format.dateTime(releasedAt) }) : t("exam.offline.releasedOn", { time: "–" });
}

/** Releases the test `testId` to its students; answers the test. */
export function releaseTest(testId) {
  return examApi(`/tests/${testId}/release`, { method: "PUT" });
}

/** The "Release all" button: one click, then `done(test)` with the test as the server answers it. */
export function releaseAllButton(testId, line, done) {
  const button = h(
    "button",
    {
      type: "button",
      class: "sl-exam-action sl-exam-action-primary sl-exam-release-all",
      title: t("exam.offline.releaseAllTitle"),
      onclick: () => act(button, line, async () => done(await releaseTest(testId))),
    },
    t("exam.offline.releaseAll")
  );
  return button;
}

/**
 * The state of a test's release with its button: "Release all" while not
 * released, "Take back release" (armed on the first click) once it is.
 * `done(test)` gets the test after either; `open` false (a closed school
 * year) shows the state alone.
 */
export function releaseLine({ testId, released, releasedAt, line, done, open = true }) {
  const state = h("span", { class: released ? "sl-exam-release-state" : "sl-exam-release-state sl-exam-release-pending" }, releaseStateText(released, releasedAt));
  const button = !open
    ? null
    : released
      ? confirmButton({
          class: "sl-exam-release-take-back",
          label: t("exam.offline.releaseTakeBack"),
          armed: t("exam.offline.releaseTakeBackArmed"),
          kind: "default",
          action: (event) => act(event.target, line, async () => done(await examApi(`/tests/${testId}/release`, { method: "DELETE" }))),
        })
      : releaseAllButton(testId, line, done);
  return h("span", { class: "sl-exam-release", "data-released": released ? "1" : "0" }, state, button ? " " : null, button);
}
