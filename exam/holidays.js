/**
 * Austria's public holidays and the school holidays of §2 Schulzeitgesetz
 * 1985 for one school year (`school-calendar`, school-calendar design D3): a
 * school year's dates and a federal state in, a list of entries out. Pure and
 * free of the database; `calendar.js` stores what this computes.
 *
 * An entry is `{ fromDate, toDate, kind, code }` with ISO dates, `kind`
 * `holiday` (a public holiday) or `vacation` (school holidays and school-free
 * days), and `code` the rule that made it, which also selects its name in the
 * reader's language (`exam.calendar.code.<code>`).
 *
 * Checked on 2026-12-18 against §2 in the RIS and the national holiday
 * calendar 2026/27 of oesterreich.gv.at (`test/exam-holidays.test.js`).
 */

/** The nine federal states, as stored in `school_year.region`. */
export const regions = Object.freeze(["burgenland", "carinthia", "lower-austria", "upper-austria", "salzburg", "styria", "tyrol", "vorarlberg", "vienna"]);

/**
 * Per state: the Monday of February the semester break starts on by law
 * (§2 (2) 1 b), and the patron saint's feast day (§2 (4) 2) as "MM-DD";
 * Carinthia also keeps its state holiday on 10 October.
 */
const stateRules = {
  burgenland: { week: 2, patron: ["11-11"] },
  carinthia: { week: 2, patron: ["03-19"], stateDay: "10-10" },
  "lower-austria": { week: 1, patron: ["11-15"] },
  "upper-austria": { week: 3, patron: ["05-04"] },
  salzburg: { week: 2, patron: ["09-24"] },
  styria: { week: 3, patron: ["03-19"] },
  tyrol: { week: 2, patron: ["03-19"] },
  vorarlberg: { week: 2, patron: ["03-19"] },
  vienna: { week: 1, patron: ["11-15"] },
};

/**
 * Semester breaks moved by one week for one state and year by ordinance under
 * §2 (2a): `"<state>:<year of the February>"` to the Monday it starts on. One
 * line per ordinance; where nothing is entered, the law's week applies.
 */
const movedSemesterBreaks = {
  "tyrol:2027": { week: 3, source: "BGBl. II Nr. 322/2025" },
  "salzburg:2027": { week: 3, source: "BGBl. II Nr. 343/2025" },
  "vorarlberg:2027": { week: 3, source: "BGBl. II Nr. 297/2025" },
};

/** "YYYY-MM-DD" of a UTC date. */
const iso = (date) => date.toISOString().slice(0, 10);

/** The date `days` after `date` (both ISO). */
export function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return iso(new Date(Date.UTC(year, month - 1, day + days)));
}

/** Easter Sunday of `year`, ISO, by the Gregorian computus (Meeus/Jones/Butcher). */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(Date.UTC(year, month - 1, day)));
}

/** The `n`th Monday of February `year`, ISO. */
function februaryMonday(year, n) {
  const first = new Date(Date.UTC(year, 1, 1));
  const offset = (8 - first.getUTCDay()) % 7; // days to the first Monday
  return iso(new Date(Date.UTC(year, 1, 1 + offset + 7 * (n - 1))));
}

/** The week of February `year` the semester break of `region` starts in, with the ordinance that moved it, if any. */
export function semesterBreakWeek(region, year) {
  const moved = movedSemesterBreaks[`${region}:${year}`];
  return moved ? { week: moved.week, source: moved.source } : { week: stateRules[region].week, source: null };
}

/** Every entry the rules make for the calendar year `year`, unclipped. */
function rulesOf(year, region) {
  const on = (monthDay) => `${year}-${monthDay}`;
  const easter = easterSunday(year);
  const entries = [
    ["holiday", "new-year", on("01-01")],
    ["holiday", "epiphany", on("01-06")],
    ["holiday", "easter-monday", addDays(easter, 1)],
    ["holiday", "labour-day", on("05-01")],
    ["holiday", "ascension", addDays(easter, 39)],
    ["holiday", "whit-monday", addDays(easter, 50)],
    ["holiday", "corpus-christi", addDays(easter, 60)],
    ["holiday", "assumption", on("08-15")],
    ["holiday", "national-day", on("10-26")],
    ["holiday", "all-saints", on("11-01")],
    ["holiday", "immaculate-conception", on("12-08")],
    ["holiday", "christmas-day", on("12-25")],
    ["holiday", "st-stephens-day", on("12-26")],
    ["vacation", "autumn-break", on("10-27"), on("10-31")],
    ["vacation", "all-souls", on("11-02")],
    ["vacation", "christmas-break", on("12-24"), `${year + 1}-01-06`],
    // The Saturday before Palm Sunday to Easter Monday; the Saturday before Whit Sunday to Whit Monday.
    ["vacation", "easter-break", addDays(easter, -8), addDays(easter, 1)],
    ["vacation", "whitsun-break", addDays(easter, 48), addDays(easter, 50)],
  ];
  if (region) {
    const rules = stateRules[region];
    const monday = februaryMonday(year, semesterBreakWeek(region, year).week);
    entries.push(["vacation", "semester-break", monday, addDays(monday, 5)]);
    for (const day of rules.patron) entries.push(["vacation", "patron-saint", on(day)]);
    if (rules.stateDay) entries.push(["vacation", "state-day", on(rules.stateDay)]);
  }
  return entries.map(([kind, code, fromDate, toDate = fromDate]) => ({ fromDate, toDate, kind, code }));
}

/**
 * The public holidays and school holidays of the school year from `startsOn`
 * to `endsOn` (ISO) in `region` (one of `regions`, or null), in order of date.
 * Each entry is clipped to the year, and one that lies outside it is left out
 * - so is 15 August, in the summer between two years. Without a region the
 * semester break and the patron saint's day are left out. A day that lies
 * within a break of the same year is part of that break and not entered on
 * its own (Christmas Day, Easter Monday, Whit Monday, 19 March when Easter is
 * early).
 */
export function holidaysOf({ startsOn, endsOn }, region = null) {
  if (region !== null && !regions.includes(region)) throw new Error(`Unknown federal state "${region}".`);
  const first = Number(startsOn.slice(0, 4));
  const last = Number(endsOn.slice(0, 4));
  const all = [];
  for (let year = first - 1; year <= last; year++) all.push(...rulesOf(year, region));
  const clipped = all
    .filter((entry) => entry.toDate >= startsOn && entry.fromDate <= endsOn)
    .map((entry) => ({ ...entry, fromDate: entry.fromDate < startsOn ? startsOn : entry.fromDate, toDate: entry.toDate > endsOn ? endsOn : entry.toDate }));
  const breaks = clipped.filter((entry) => entry.kind === "vacation" && entry.fromDate !== entry.toDate);
  return clipped
    .filter((entry) => breaks.includes(entry) || !breaks.some((stretch) => stretch.fromDate <= entry.fromDate && entry.toDate <= stretch.toDate))
    .sort((a, b) => a.fromDate.localeCompare(b.fromDate) || a.code.localeCompare(b.code));
}
