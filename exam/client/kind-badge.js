/**
 * A page's kind (`material-names`) as a short tag in the kind's colour
 * (`corpus-picker`, picker-kind-tags D2): the letters for the eye, the full
 * word for assistive technology. Shared by the pickers and the planning pages.
 */

import { h, t } from "./frame.js";

/** The tag for `kind`, or null for a page without one. */
export function kindBadge(kind) {
  if (!kind) return null;
  return h("abbr", { class: `sl-exam-kind sl-exam-kind-${kind.toLowerCase()}`, "data-kind": kind, title: t("exam.curriculum.kindTitle", { kind }) }, kind);
}
