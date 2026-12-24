import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// The reader's design values (`reader-themes`, reader-theme-foundation D5): a
// colour is written in the token file or in a theme's file and nowhere else,
// light and dark are two sets of values, and no reader stylesheet writes a rule
// a second time for the dark scheme.

const directory = new URL("../css/", import.meta.url);

/** Not the reader's: the exam module's and the administration's own sheets, and the deck's. */
const notTheReaders = new Set(["admin.css", "exam.css", "module-base.css", "reveal.css", "reveal-theme-moon.css"]);

const holdsValues = (file) => file === "tokens.css" || /^theme-[\w-]+\.css$/.test(file);

const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "));

const sheets = fs
  .readdirSync(directory)
  .filter((file) => file.endsWith(".css") && !notTheReaders.has(file))
  .map((file) => ({ file, css: withoutComments(fs.readFileSync(new URL(file, directory), "utf8")) }));

const named =
  "white|black|red|green|blue|yellow|orange|purple|pink|brown|gr[ae]y|silver|navy|teal|lime|maroon|olive|aqua|cyan|magenta|fuchsia|crimson|gold|violet|indigo|tomato|(?:dark|light|medium|deep|pale)[a-z]+";
const colour = new RegExp(`#[0-9a-f]{3,8}\\b|\\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\\(|(?<![\\w-])(?:${named})(?![\\w-])`, "i");

/** Every declaration of a sheet that writes a colour of its own, as `file:line: property: value`. */
export function colourLiterals(file, css) {
  const found = [];
  for (const rule of css.matchAll(/(?<=[{;])(\s*)([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)) {
    const value = rule[3].replace(/var\(--[\w-]+/g, "").replace(/(["']).*?\1/g, "");
    if (!colour.test(value)) continue;
    const line = css.slice(0, rule.index + rule[1].length).split("\n").length;
    found.push(`css/${file}:${line}: ${rule[2]}: ${rule[3].trim()}`);
  }
  return found;
}

/** The declarations of the block that starts at `opening`, as a map of custom property to value. */
function variablesAt(css, opening) {
  const start = css.indexOf(opening);
  assert.ok(start >= 0, `css/tokens.css holds ${opening}`);
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return new Map([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

const tokens = sheets.find(({ file }) => file === "tokens.css").css;
const light = variablesAt(tokens, ":root");
const dark = variablesAt(tokens, 'html[data-sl-scheme="dark"]');
const device = variablesAt(tokens, 'html[data-sl-scheme="system"]');
const isColour = (value) => colour.test(value);

test("the check for a colour of its own finds one and names file and line", () => {
  assert.deepEqual(colourLiterals("a.css", "p {\n  margin: 0;\n  color: #0000ee;\n}\nb { color: darkblue; border: 1px solid var(--sl-red-line) }"), [
    "css/a.css:3: color: #0000ee",
    "css/a.css:5: color: darkblue",
  ]);
  assert.deepEqual(colourLiterals("a.css", "p { color: var(--sl-ink); background: color-mix(in srgb, var(--sl-accent) 10%, transparent); white-space: pre }"), []);
});

test("a reader stylesheet names a colour only where a variable is given its value", () => {
  assert.deepEqual(sheets.filter(({ file }) => !holdsValues(file)).flatMap(({ file, css }) => colourLiterals(file, css)), []);
});

test("every colour variable has a value for the dark scheme, and the device's dark scheme is the same one", () => {
  const colours = [...light].filter(([, value]) => isColour(value)).map(([name]) => name);
  assert.ok(colours.length > 30, "the token file gives the reader's colours");
  assert.deepEqual(colours.filter((name) => !dark.has(name)), [], "colour variables without a dark value");
  assert.deepEqual([...dark.keys()].filter((name) => !light.has(name)), [], "dark values of no light variable");
  assert.deepEqual([...device], [...dark], "the two dark blocks hold the same values");
});

test("no reader stylesheet has a rule for the dark scheme", () => {
  const found = sheets.flatMap(({ file, css }) =>
    [...css.matchAll(/([^{}]+)\{/g)]
      .filter(([, selector]) => /\.dark-mode\b/.test(selector) || (!holdsValues(file) && /data-sl-scheme|prefers-color-scheme/.test(selector)))
      .map(([, selector]) => `css/${file}: ${selector.trim()}`)
  );
  assert.deepEqual(found, []);
});

test("every variable a theme has to give is given, and every one a reader stylesheet uses is defined", () => {
  const required = [
    ..."paper ink soft line wash edge cover float link focus scrim shadow on-accent accent accent-deep accent-wash topic-none mark open open-text measure pad radius-s radius-m radius-l".split(" "),
    ...Array.from({ length: 8 }, (_, index) => `topic-${index + 1}`),
    ...["other", "tech", "pres", "exe"].flatMap((kind) => [`kind-${kind}`, `kind-${kind}-text`]),
    ...["", "-red", "-orange", "-yellow", "-green", "-blue", "-purple"].map((name) => `highlight${name}`),
    ..."background foreground token-keyword token-constant token-string token-string-expression token-comment token-function token-parameter token-punctuation token-link".split(" ").map((name) => `code-${name}`),
  ].map((name) => `--sl-${name}`);
  const given = new Set([...tokens.matchAll(/(--sl-[\w-]+)\s*:/g)].map((match) => match[1]));
  assert.deepEqual(required.filter((name) => !given.has(name)), []);

  const defined = new Set(sheets.flatMap(({ css }) => [...css.matchAll(/(--sl-[\w-]+)\s*:/g)].map((match) => match[1])));
  // A use with a fallback may be of a variable the markup or the script sets.
  const used = sheets.flatMap(({ file, css }) => [...css.matchAll(/var\((--sl-[\w-]+)\s*\)/g)].map((match) => [match[1], file]));
  assert.deepEqual(used.filter(([name]) => !defined.has(name)), []);
});

/** A hex colour as its three channels, 0 to 255. */
const channels = (hex) => hex.match(/[0-9a-f]{2}/gi).map((part) => parseInt(part, 16));

/** The contrast of two colours given by their channels (WCAG 2). */
function contrast(one, other) {
  const luminance = (colour) => {
    const [r, g, b] = colour.map((channel) => channel / 255).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test("white text on a folder's colour has a contrast of at least 4.5:1", () => {
  for (const values of [light, dark]) {
    for (const [name, value] of values) {
      if (!/^--sl-topic-/.test(name)) continue;
      const ratio = contrast(channels(values.get("--sl-on-accent")), channels(value));
      assert.ok(ratio >= 4.5, `${name} ${value}: ${ratio.toFixed(2)}`);
    }
  }
});

test("text and the kinds have a contrast of at least 4.5:1 on the ground of every tab of the material (reader-topic-tabs)", () => {
  for (const values of [light, dark]) {
    const colour = (name) => channels(values.get(name));
    const share = parseFloat(values.get("--sl-wash-share")) / 100;
    const tints = [...values.keys()].filter((name) => /^--sl-topic-/.test(name));
    assert.equal(tints.length, 9, "eight numbers and the tab without one");
    for (const topic of tints) {
      const ground = colour(topic).map((channel, index) => channel * share + colour("--sl-wash-with")[index] * (1 - share));
      for (const text of ["--sl-ink", "--sl-soft"]) {
        const ratio = contrast(colour(text), ground);
        assert.ok(ratio >= 4.5, `${text} on the ground of ${topic}: ${ratio.toFixed(2)}`);
      }
    }
    // A chip has a ground of its own on every tint.
    for (const kind of ["other", "tech", "pres", "exe"]) {
      const ratio = contrast(colour(`--sl-kind-${kind}-text`), colour(`--sl-kind-${kind}`));
      assert.ok(ratio >= 4.5, `the chip ${kind}: ${ratio.toFixed(2)}`);
    }
  }
});
