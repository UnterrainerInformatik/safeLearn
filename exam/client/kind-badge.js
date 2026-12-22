/**
 * A page's kind (`material-names`) as a short tag in the kind's colour
 * (`corpus-picker`, picker-kind-tags D2): the letters for the eye, the kind in
 * full as its title and for assistive technology. Shared by the pickers and
 * the planning pages.
 */

import { h, t } from "./frame.js";

/** The kinds with a colour or a meaning of their own, in full (planning-page-insights D9). */
const kindNames = {
  PRES: () => t("exam.kinds.PRES"),
  TECH: () => t("exam.kinds.TECH"),
  EXE: () => t("exam.kinds.EXE"),
  ROUT: () => t("exam.kinds.ROUT"),
  HW: () => t("exam.kinds.HW"),
  STST: () => t("exam.kinds.STST"),
  MTST: () => t("exam.kinds.MTST"),
  PROJ: () => t("exam.kinds.PROJ"),
};

/** The kinds the legend explains, in the order of a unit's pages. */
export const namedKinds = Object.freeze(Object.keys(kindNames));

/** `kind` in full, or by its letters when it is none the module knows. */
export function kindName(kind) {
  return kindNames[kind]?.() ?? t("exam.curriculum.kindTitle", { kind });
}

/** The tag for `kind`, or null for a page without one. */
export function kindBadge(kind) {
  if (!kind) return null;
  const name = kindName(kind);
  return h("abbr", { class: `sl-exam-kind sl-exam-kind-${kind.toLowerCase()}`, "data-kind": kind, role: "img", title: name, "aria-label": name }, kind);
}
