import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// The exam module's design values (exam-ui-foundation-and-delete-tiers D1): a
// colour is written once, in a variable, so light and dark mode are decided in
// one place and no page falls out of them.

const css = fs.readFileSync(new URL("../css/exam.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));

const colour = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(|\b(?:white|black|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|navy|teal|lime|maroon|olive|aqua|fuchsia|crimson|gold|violet)\b/i;

test("css/exam.css names a colour only where a variable is defined", () => {
  const found = [];
  for (const rule of css.matchAll(/[{;]\s*([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
    if (rule[1].startsWith("--")) continue;
    if (colour.test(rule[2].replace(/var\([^()]*\)/g, "").replace(/(["']).*?\1/g, ""))) found.push(`${css.slice(0, rule.index).split("\n").length + 1}: ${rule[1]}: ${rule[2].trim()}`);
  }
  assert.deepEqual(found, []);
});

test("every design variable css/exam.css uses is defined in it", () => {
  const defined = new Set([...css.matchAll(/(--sl-exam-[\w-]+)\s*[:{]/g)].map((match) => match[1]));
  const used = new Set([...css.matchAll(/var\((--sl-exam-[\w-]+)(?=\s*\))/g)].map((match) => match[1]));
  // Measured by the client, always with a fallback or set on the element.
  assert.deepEqual([...used].filter((name) => !defined.has(name)), []);
});
