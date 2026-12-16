/**
 * The module's icons (`exam/client/icons.js`) are the shapes of the installed
 * `lucide-static`, so an update of the package that changes one is noticed.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { shapes } from "../exam/client/icons.js";

const nodes = JSON.parse(readFileSync(new URL("../node_modules/lucide-static/icon-nodes.json", import.meta.url), "utf8"));

test("every icon of the module has the shapes lucide-static draws", () => {
  for (const [name, shape] of Object.entries(shapes)) {
    const original = nodes[name]?.map(([tag, { key, ...attributes }]) => [tag, Object.fromEntries(Object.entries(attributes).map(([k, v]) => [k, String(v)]))]);
    assert.deepEqual(shape, original, name);
  }
});
