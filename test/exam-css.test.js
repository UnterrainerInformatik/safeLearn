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

// The page's layers (comment at .sl-exam-bar): the module bar is sticky and so
// a stacking context, its lists rise no higher than the bar itself - it has to
// stand above every sticky header and popover of a sheet, and the top bar above
// all of the content, or the crumbs' lists open behind the gradebook's header.
test("the module bar and the top bar stand above the content's layers", () => {
  const zOf = (source, selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&");
    const rule = source.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
    assert.ok(rule, `rule ${selector}`);
    return Number(rule[1].match(/z-index:\s*(-?\d+)/)[1]);
  };
  const topbarCss = fs.readFileSync(new URL("../css/topbar.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const bar = zOf(css, ".sl-exam-bar");
  const topbar = zOf(topbarCss, "#topbar");
  const content = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((rule) => /position:\s*sticky/.test(rule[2]) && /z-index/.test(rule[2]) && !rule[1].includes(".sl-exam-bar"))
    .map((rule) => [rule[1].trim(), Number(rule[2].match(/z-index:\s*(-?\d+)/)[1])]);
  assert.deepEqual(content.filter(([, z]) => z >= bar), [], "sticky content below the module bar");
  const popups = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((rule) => /z-index/.test(rule[2]))
    .map((rule) => [rule[1].trim(), Number(rule[2].match(/z-index:\s*(-?\d+)/)[1])])
    .filter(([selector, z]) => z >= topbar && !/ghost|enlarged|fullscreen/.test(selector));
  assert.deepEqual(popups, [], "content below the top bar, but for drag ghosts and the enlarged photo");
});

// `--sl-exam-text-on-light` is the ink of surfaces that stay light in the dark
// theme (the top bar's buttons). On a theme surface it is near-black on dark
// in dark mode - the plan's tags were (lesson-forecast, task 7.3).
test("no rule sets the light-only ink on a theme surface", () => {
  const found = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter((rule) => /color:\s*var\(--sl-exam-text-on-light\)/.test(rule[2]) && /background(?:-color)?:\s*var\(--sl-exam-surface[\w-]*\)/.test(rule[2]))
    .map((rule) => rule[1].trim());
  assert.deepEqual(found, []);
});
