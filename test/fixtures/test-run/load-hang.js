// A fixture of test/test-run.test.js: a file that never finishes loading, so none of its tests
// starts. The interval keeps the top-level await from being reported as unsettled.
import { test } from "node:test";

await new Promise(() => setInterval(() => {}, 1000));

test("a check that never starts", () => {});
