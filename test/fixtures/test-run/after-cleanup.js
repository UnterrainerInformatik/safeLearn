// A fixture of test/test-run.test.js: a passing file that leaves an interval open and cleans up
// asynchronously in its after hook; the cleanup writes the marker the check reads.
import { writeFile } from "node:fs/promises";
import { after, test } from "node:test";

setInterval(() => {}, 1000);

after(async () => {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  await writeFile(process.env.SAFELEARN_FIXTURE_MARKER, "cleaned up");
});

test("a check whose file cleans up after it", () => {});
