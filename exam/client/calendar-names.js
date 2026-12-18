/**
 * The names of the school calendar in the reader's language
 * (`school-calendar`, design D3): of a filled-in holiday by its `code`, of a
 * federal state, of the three kinds, and the name an entry is shown by. Free
 * of DOM code: the browser's calendar and the MCP tools (`get_calendar`)
 * share it, each with its own `t`.
 *
 * Every key is spelled out, so the catalog check finds each in use.
 */

/** The name of the holiday `code` stands for, or null for a code this build does not know. */
export function holidayName(code, t) {
  const names = {
    "new-year": () => t("exam.calendar.codes.newYear"),
    epiphany: () => t("exam.calendar.codes.epiphany"),
    "easter-monday": () => t("exam.calendar.codes.easterMonday"),
    "labour-day": () => t("exam.calendar.codes.labourDay"),
    ascension: () => t("exam.calendar.codes.ascension"),
    "whit-monday": () => t("exam.calendar.codes.whitMonday"),
    "corpus-christi": () => t("exam.calendar.codes.corpusChristi"),
    assumption: () => t("exam.calendar.codes.assumption"),
    "national-day": () => t("exam.calendar.codes.nationalDay"),
    "all-saints": () => t("exam.calendar.codes.allSaints"),
    "immaculate-conception": () => t("exam.calendar.codes.immaculateConception"),
    "christmas-day": () => t("exam.calendar.codes.christmasDay"),
    "st-stephens-day": () => t("exam.calendar.codes.stStephensDay"),
    "autumn-break": () => t("exam.calendar.codes.autumnBreak"),
    "all-souls": () => t("exam.calendar.codes.allSouls"),
    "christmas-break": () => t("exam.calendar.codes.christmasBreak"),
    "semester-break": () => t("exam.calendar.codes.semesterBreak"),
    "easter-break": () => t("exam.calendar.codes.easterBreak"),
    "whitsun-break": () => t("exam.calendar.codes.whitsunBreak"),
    "patron-saint": () => t("exam.calendar.codes.patronSaint"),
    "state-day": () => t("exam.calendar.codes.stateDay"),
  };
  return names[code]?.() ?? null;
}

/** The name of a federal state (`regions` of `holidays.js`). */
export function regionName(region, t) {
  const names = {
    burgenland: () => t("exam.calendar.regions.burgenland"),
    carinthia: () => t("exam.calendar.regions.carinthia"),
    "lower-austria": () => t("exam.calendar.regions.lowerAustria"),
    "upper-austria": () => t("exam.calendar.regions.upperAustria"),
    salzburg: () => t("exam.calendar.regions.salzburg"),
    styria: () => t("exam.calendar.regions.styria"),
    tyrol: () => t("exam.calendar.regions.tyrol"),
    vorarlberg: () => t("exam.calendar.regions.vorarlberg"),
    vienna: () => t("exam.calendar.regions.vienna"),
  };
  return names[region]?.() ?? region;
}

/** The name of a kind of time off: public holiday, school holidays, free. */
export function kindName(kind, t) {
  if (kind === "holiday") return t("exam.calendar.kinds.holiday");
  if (kind === "vacation") return t("exam.calendar.kinds.vacation");
  return t("exam.calendar.kinds.free");
}

/** The name an entry is shown by: the one a person gave, else its holiday's, else its kind's. */
export function entryName(entry, t) {
  return entry.label ?? (entry.code ? holidayName(entry.code, t) : null) ?? kindName(entry.kind, t);
}

/** The kinds of event (`calendar-events`, design D4), in the order the legend and the choice show them. */
export const eventKinds = Object.freeze(["matura-written", "matura-oral", "grade-deadline", "other"]);

/** The name of a kind of event: Matura written, Matura oral, grade deadline, other. */
export function eventKindName(kind, t) {
  if (kind === "matura-written") return t("exam.calendar.events.kinds.maturaWritten");
  if (kind === "matura-oral") return t("exam.calendar.events.kinds.maturaOral");
  if (kind === "grade-deadline") return t("exam.calendar.events.kinds.gradeDeadline");
  return t("exam.calendar.events.kinds.other");
}

/** The name an event is shown by: the one a person gave, else its kind's. */
export function eventName(event, t) {
  return event.label ?? eventKindName(event.kind, t);
}

const eventShapes = {
  "matura-written": '<rect x="1.5" y="1.5" width="9" height="9"/>',
  "matura-oral": '<circle cx="6" cy="6" r="4.75"/>',
  "grade-deadline": '<path d="M6 0.8 L11.3 10.8 L0.7 10.8 Z"/>',
  other: '<path d="M6 0.6 L11.4 6 L6 11.4 L0.6 6 Z"/>',
};

/**
 * The mark of a kind of event (design D4): a small shape of its own, in its
 * own colour (`--sl-exam-event-<kind>`), so the colour never carries the
 * meaning alone. Decorative: whoever shows it names the event in words.
 * The calendar, the date picker, the start page and the lesson log share it.
 */
export function eventMark(kind) {
  const known = eventShapes[kind] ? kind : "other";
  const mark = document.createElement("span");
  mark.className = `sl-exam-event-mark sl-exam-event-${known}`;
  mark.dataset.eventKind = known;
  mark.setAttribute("aria-hidden", "true");
  mark.innerHTML = `<svg viewBox="0 0 12 12" focusable="false">${eventShapes[known]}</svg>`;
  return mark;
}
