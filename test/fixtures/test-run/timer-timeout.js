// A fixture of test/test-run.test.js: a test that times out while its timer is still pending.
import { test } from "node:test";

test("a check that times out holding a timer", () => new Promise(() => setInterval(() => {}, 1000)));
