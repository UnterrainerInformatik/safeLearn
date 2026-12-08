/**
 * The release of a test, short test or homework column, an offline test's
 * included (`gradebook-sheet`, `offline-test`, column-grade-release design
 * D6): the state line and its buttons, shared by the sheet's column dialog
 * and notices, the test's page and the correction table of a test on paper.
 *
 * "Release all" releases every result of the column in one click; "Take back
 * release" asks by a second click, since results students have seen
 * disappear from their view. There is no release of one student or one
 * group. A target is `{ testId }`, which talks to `PUT`/`DELETE
 * /tests/:id/release` and answers the test, or `{ columnId }`, which talks to
 * `PUT`/`DELETE /assessments/:id/release` and answers the column. Both carry
 * `released` and `releasedAt`.
 */

import { act } from "./classes.js";
import { confirmButton, examApi, format, h, t } from "./frame.js";

/** "Not released" or "Released on 03.12.2026, 14:05", in the reader's format. */
export function releaseStateText(released, releasedAt) {
  if (!released) return t("exam.offline.releaseNot");
  return releasedAt ? t("exam.offline.releasedOn", { time: format.dateTime(releasedAt) }) : t("exam.offline.releasedOn", { time: "–" });
}

/** The release route of a target: `{ testId }` or `{ columnId }`. */
function releasePath({ testId, columnId }) {
  return testId !== undefined && testId !== null ? `/tests/${testId}/release` : `/assessments/${columnId}/release`;
}

/** Releases the test `testId` to its students; answers the test. */
export function releaseTest(testId) {
  return examApi(releasePath({ testId }), { method: "PUT" });
}

/** Releases the column `columnId` to its students; answers the column. */
export function releaseColumn(columnId) {
  return examApi(releasePath({ columnId }), { method: "PUT" });
}

/**
 * The "Release all" button for `target` (`{ testId }` or `{ columnId }`): one
 * click, then `done(answer)` with the test or column as the server answers it.
 */
export function releaseAllButton(target, line, done) {
  const button = h(
    "button",
    {
      type: "button",
      class: "sl-exam-action sl-exam-action-primary sl-exam-release-all",
      title: target.testId !== undefined && target.testId !== null ? t("exam.offline.releaseAllTitle") : t("exam.gradebook.releaseAllTitle"),
      onclick: () => act(button, line, async () => done(await examApi(releasePath(target), { method: "PUT" }))),
    },
    t("exam.offline.releaseAll")
  );
  return button;
}

/**
 * The state of a test's or a column's release with its button: "Release all"
 * while not released, "Take back release" (armed on the first click) once it
 * is. Names the test by `testId` or the column by `columnId`. `done(answer)`
 * gets the test or column after either; `open` false (a closed school year)
 * shows the state alone.
 */
export function releaseLine({ testId, columnId, released, releasedAt, line, done, open = true }) {
  const target = { testId, columnId };
  const state = h("span", { class: released ? "sl-exam-release-state" : "sl-exam-release-state sl-exam-release-pending" }, releaseStateText(released, releasedAt));
  const button = !open
    ? null
    : released
      ? confirmButton({
          class: "sl-exam-release-take-back",
          label: t("exam.offline.releaseTakeBack"),
          armed: t("exam.offline.releaseTakeBackArmed"),
          kind: "default",
          action: (event) => act(event.target, line, async () => done(await examApi(releasePath(target), { method: "DELETE" }))),
        })
      : releaseAllButton(target, line, done);
  return h("span", { class: "sl-exam-release", "data-released": released ? "1" : "0" }, state, button ? " " : null, button);
}
