/**
 * The words of planned graded work (assessments-from-planning D6), shared by
 * the bricks, the notices and the dialog.
 */

import { t } from "./frame.js";

/** A type of graded work in words. */
export function plannedKindName(kind) {
  const names = { homework: t("exam.planned.kindHomework"), shorttest: t("exam.planned.kindShortTest"), test: t("exam.planned.kindTest"), project: t("exam.planned.kindProject"), onlinetest: t("exam.planned.kindOnlineTest") };
  return names[kind] ?? kind;
}

/** Why planned graded work waits in its lesson, in words. */
export function waitText(reason) {
  if (!reason) return t("exam.planned.waitNone");
  const texts = {
    over: () => t("exam.planned.waitOver"),
    "file-missing": () => t("exam.planned.waitFile"),
    category: () => t("exam.planned.waitCategory"),
    "units-missing": () => t("exam.planned.waitUnits"),
    "questions-missing": () => t("exam.planned.waitQuestions"),
    roster: () => t("exam.planned.waitRoster"),
  };
  return texts[reason.key]?.() ?? reason.key;
}
