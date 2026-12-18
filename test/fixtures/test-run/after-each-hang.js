// A fixture of test/test-run.test.js: an afterEach that waits for something that never happens,
// while an interval keeps the process alive. Not a check of its own.
import { afterEach, test } from "node:test";

afterEach(() => new Promise(() => setInterval(() => {}, 1000)));

test("a check whose afterEach never returns", () => {});
