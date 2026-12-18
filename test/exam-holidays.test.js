/**
 * The holiday rules (`school-calendar`, design D3), unit by unit: Easter by
 * the computus, the school year 2026/27 against the national holiday calendar
 * of oesterreich.gv.at (checked 2026-12-18) for Upper Austria, Vienna and
 * Tyrol - Tyrol's semester break moved by ordinance - and 2027/28 by the rule,
 * for which no official calendar was published yet; clipping and no region.
 *
 * No browser, no database: `exam/holidays.js` is pure.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { easterSunday, holidaysOf, regions, semesterBreakWeek } from "../exam/holidays.js";

/** The entries as `"from..to code"` lines, for a readable diff. */
const lines = (entries) => entries.map((entry) => `${entry.fromDate}..${entry.toDate} ${entry.kind} ${entry.code}`);

/** The entry with `code`, or undefined. */
const byCode = (entries, code) => entries.find((entry) => entry.code === code);

describe("Easter", () => {
  test("Easter Sunday 2024 to 2030", () => {
    assert.deepEqual(
      [2024, 2025, 2026, 2027, 2028, 2029, 2030].map(easterSunday),
      ["2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2029-04-01", "2030-04-21"]
    );
  });
});

describe("the school year 2026/27 as published", () => {
  const upperAustria = holidaysOf({ startsOn: "2026-09-14", endsOn: "2027-07-09" }, "upper-austria");

  test("Upper Austria: every entry of the year", () => {
    assert.deepEqual(lines(upperAustria), [
      "2026-10-26..2026-10-26 holiday national-day",
      "2026-10-27..2026-10-31 vacation autumn-break",
      "2026-11-01..2026-11-01 holiday all-saints",
      "2026-11-02..2026-11-02 vacation all-souls",
      "2026-12-08..2026-12-08 holiday immaculate-conception",
      "2026-12-24..2027-01-06 vacation christmas-break",
      "2027-02-15..2027-02-20 vacation semester-break",
      "2027-03-20..2027-03-29 vacation easter-break",
      "2027-05-01..2027-05-01 holiday labour-day",
      "2027-05-04..2027-05-04 vacation patron-saint",
      "2027-05-06..2027-05-06 holiday ascension",
      "2027-05-15..2027-05-17 vacation whitsun-break",
      "2027-05-27..2027-05-27 holiday corpus-christi",
    ]);
  });

  test("Vienna: the semester break from the first Monday of February, Leopold on 15 November", () => {
    const vienna = holidaysOf({ startsOn: "2026-09-07", endsOn: "2027-07-02" }, "vienna");
    assert.deepEqual(byCode(vienna, "semester-break"), { fromDate: "2027-02-01", toDate: "2027-02-06", kind: "vacation", code: "semester-break" });
    assert.equal(byCode(vienna, "patron-saint").fromDate, "2026-11-15");
    assert.equal(byCode(vienna, "easter-break").fromDate, "2027-03-20");
    assert.equal(byCode(vienna, "whitsun-break").toDate, "2027-05-17");
  });

  test("Tyrol: the semester break moved to the third week by ordinance, Joseph on 19 March", () => {
    const tyrol = holidaysOf({ startsOn: "2026-09-14", endsOn: "2027-07-09" }, "tyrol");
    assert.deepEqual(byCode(tyrol, "semester-break"), { fromDate: "2027-02-15", toDate: "2027-02-20", kind: "vacation", code: "semester-break" });
    assert.deepEqual(semesterBreakWeek("tyrol", 2027), { week: 3, source: "BGBl. II Nr. 322/2025" });
    assert.equal(byCode(tyrol, "patron-saint").fromDate, "2027-03-19");
  });

  test("Burgenland and Carinthia keep the second week; Carinthia has 10 October as well", () => {
    const carinthia = holidaysOf({ startsOn: "2026-09-14", endsOn: "2027-07-09" }, "carinthia");
    assert.equal(byCode(carinthia, "semester-break").fromDate, "2027-02-08");
    assert.equal(byCode(carinthia, "state-day").fromDate, "2026-10-10");
    assert.equal(byCode(holidaysOf({ startsOn: "2026-09-07", endsOn: "2027-07-02" }, "burgenland"), "semester-break").fromDate, "2027-02-08");
  });

  test("15 August is not entered, and the holidays within a break are part of it", () => {
    for (const code of ["assumption", "christmas-day", "st-stephens-day", "new-year", "epiphany", "easter-monday", "whit-monday"]) {
      assert.equal(byCode(upperAustria, code), undefined, code);
    }
  });
});

describe("the school year 2027/28 by the rule", () => {
  test("Upper Austria", () => {
    const entries = holidaysOf({ startsOn: "2027-09-13", endsOn: "2028-07-07" }, "upper-austria");
    assert.deepEqual(byCode(entries, "semester-break"), { fromDate: "2028-02-21", toDate: "2028-02-26", kind: "vacation", code: "semester-break" });
    assert.deepEqual(byCode(entries, "easter-break"), { fromDate: "2028-04-08", toDate: "2028-04-17", kind: "vacation", code: "easter-break" });
    assert.deepEqual(byCode(entries, "whitsun-break"), { fromDate: "2028-06-03", toDate: "2028-06-05", kind: "vacation", code: "whitsun-break" });
    assert.equal(byCode(entries, "ascension").fromDate, "2028-05-25");
    assert.equal(byCode(entries, "corpus-christi").fromDate, "2028-06-15");
    assert.equal(byCode(entries, "christmas-break").fromDate, "2027-12-24");
  });

  test("Vienna and Tyrol: the law's weeks, as no ordinance is entered", () => {
    assert.equal(byCode(holidaysOf({ startsOn: "2027-09-06", endsOn: "2028-06-30" }, "vienna"), "semester-break").fromDate, "2028-02-07");
    assert.equal(byCode(holidaysOf({ startsOn: "2027-09-13", endsOn: "2028-07-07" }, "tyrol"), "semester-break").fromDate, "2028-02-14");
  });
});

describe("clipping and regions", () => {
  test("an entry reaching over either end of the year is cut at it", () => {
    const entries = holidaysOf({ startsOn: "2026-10-29", endsOn: "2026-12-28" }, "upper-austria");
    assert.deepEqual(lines(entries), [
      "2026-10-29..2026-10-31 vacation autumn-break",
      "2026-11-01..2026-11-01 holiday all-saints",
      "2026-11-02..2026-11-02 vacation all-souls",
      "2026-12-08..2026-12-08 holiday immaculate-conception",
      "2026-12-24..2026-12-28 vacation christmas-break",
    ]);
  });

  test("without a region: no semester break and no patron saint", () => {
    const entries = holidaysOf({ startsOn: "2026-09-14", endsOn: "2027-07-09" });
    assert.equal(byCode(entries, "semester-break"), undefined);
    assert.equal(byCode(entries, "patron-saint"), undefined);
    for (const code of ["autumn-break", "christmas-break", "easter-break", "whitsun-break", "national-day", "corpus-christi"]) assert.ok(byCode(entries, code), code);
  });

  test("the nine federal states, and an unknown one refused", () => {
    assert.equal(regions.length, 9);
    for (const region of regions) assert.ok(byCode(holidaysOf({ startsOn: "2026-09-07", endsOn: "2027-07-09" }, region), "semester-break"), region);
    assert.throws(() => holidaysOf({ startsOn: "2026-09-14", endsOn: "2027-07-09" }, "bavaria"));
  });

  test("every code appears at most once in a school year", () => {
    const codes = holidaysOf({ startsOn: "2026-09-07", endsOn: "2027-07-09" }, "carinthia").map((entry) => entry.code);
    assert.equal(new Set(codes).size, codes.length);
  });
});
