/**
 * What a reader starts with (`reader-lesson-log-entry`, design D4): the page
 * the instance's root leads to and the choice the settings menu shows, as pure
 * functions. The root itself and the menu are checked in `test/exam.test.js`.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { rememberedCourse, startChoice, startOf, startTarget } from "../start-page.js";

const wmc = { id: 4, subject: "WMC", className: "4ahif" };
const pos = { id: 7, subject: "POS", className: "4ahif" };
const startPage = "/md/welcome.md";
const lastVisitedUrl = "/md/last.md";
const target = (values) => startTarget({ studentCourses: [], startPage, lastVisitedUrl, ...values });

describe("the root opens what the reader chose to start with", () => {
  test("the lesson log of the remembered course", () => {
    assert.equal(target({ st: "l", studentCourses: [wmc, pos], gc: 7 }), "/exam/my/courses/7/plan");
    assert.equal(target({ st: "l", studentCourses: [wmc, pos], gc: "7" }), "/exam/my/courses/7/plan");
  });

  test("the next lesson's course when the remembered one is gone, or none was", () => {
    assert.equal(target({ st: "l", studentCourses: [wmc], gc: 7 }), "/exam/my/courses/4/plan");
    assert.equal(target({ st: "l", studentCourses: [wmc, pos] }), "/exam/my/courses/4/plan");
    assert.equal(rememberedCourse([], 7), undefined);
  });

  test("the start page for the lesson log without a course, whatever `sl` says", () => {
    assert.equal(target({ st: "l", gc: 7 }), startPage);
    assert.equal(target({ st: "l", sl: 1 }), startPage);
  });

  test("the last visited page, and the start page without one", () => {
    assert.equal(target({ st: "v", studentCourses: [wmc] }), lastVisitedUrl);
    assert.equal(target({ st: "v", lastVisitedUrl: undefined, studentCourses: [wmc] }), startPage);
  });
});

describe("a reader who never chose", () => {
  test("a student with a course starts with its lesson log, whatever `sl` says", () => {
    for (const sl of [undefined, 0, 1]) assert.equal(target({ sl, studentCourses: [wmc] }), "/exam/my/courses/4/plan");
  });

  test("a student who chose the start page gets it", () => {
    assert.equal(target({ st: "h", sl: 0, studentCourses: [wmc] }), startPage);
    assert.equal(target({ st: "h", sl: 1, studentCourses: [wmc] }), startPage);
  });

  test("anybody without a course starts as before, by `sl`", () => {
    assert.equal(target({ sl: 1 }), lastVisitedUrl);
    assert.equal(target({ sl: 1, lastVisitedUrl: undefined }), startPage);
    assert.equal(target({ sl: 0 }), startPage);
    assert.equal(target({}), startPage);
  });
});

describe("the choice the menu shows", () => {
  test("what applies at that moment", () => {
    assert.equal(startChoice({ studentCourses: [wmc] }), "l");
    assert.equal(startChoice({ sl: 1, studentCourses: [] }), "v");
    assert.equal(startChoice({ studentCourses: [] }), "h");
    assert.equal(startChoice({ st: "l", studentCourses: [] }), "h", "the lesson log is not offered then");
  });

  test("a value that is no choice reads as never chosen", () => {
    assert.deepEqual(["h", "l", "v", "x", "", 1, null, undefined].map(startOf), ["h", "l", "v", undefined, undefined, undefined, undefined, undefined]);
  });
});
