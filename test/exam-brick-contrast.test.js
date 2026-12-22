import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// The bricks' colours (planning-bricks D1): a brick's text keeps a contrast of
// at least 4.5:1 to what is behind it, for every kind, on every ground a brick
// lies on - a plain tray, the running or next lesson and a cancelled one, each
// also chosen, a curriculum's block, the lesson plan's ghost with its wash - in light
// and in dark mode. The colours are composed as the browser lays them: the
// ground, the tray over it, the brick's fill, the wash, and the gloss at its
// strongest, the top edge. The quiet text, a link, a placeholder, the grip at
// rest and a field's border are held to their ratios too
// (planning-ui-foundations D11), and so are the held box on a brick, the
// note's offer and placeholder, and a past lesson's count of entries not
// checked off (planning-quiet-editing D3, D4, D8).

const css = fs.readFileSync(new URL("../css/exam.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

/** The variables of the first rule whose selector starts with `selector`. */
function variables(selector) {
  const start = css.indexOf(`${selector}`);
  assert.ok(start >= 0, selector);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--sl-exam-[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]));
}

/** The declarations of the rule whose selector is exactly `selector`. */
function rule(selector) {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, selector);
  return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
}

const light = variables(":root {");
// The kinds' tag colours, the same in both modes (css/sidebar.css, picker-kind-tags).
const sidebar = fs.readFileSync(new URL("../css/sidebar.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const palette = Object.fromEntries([...sidebar.matchAll(/(--sl-kind-[\w-]+)\s*:\s*(#[0-9a-f]{3,6})\s*;/gi)].map((match) => [match[1], match[2]]));
const dark = { ...light, ...variables(".dark-mode,") };

/** `#rrggbb`, `#rgb` or `rgba(...)` as `[r, g, b, a]`. */
function parse(value) {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d) : hex[1].match(/../g);
    return [...digits.map((d) => parseInt(d, 16)), 1];
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/);
  assert.ok(rgb, `a colour: ${value}`);
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])];
}

/** `top` laid over the opaque `bottom`. */
const over = (top, bottom) => [0, 1, 2].map((i) => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);

const luminance = ([r, g, b]) => {
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const kinds = ["tech", "pres", "exe", "other", "text", "sitting", "task"];

for (const [mode, vars] of [["light", light], ["dark", dark]]) {
  test(`every brick's text reads on every ground in ${mode} mode (planning-bricks)`, () => {
    const colour = (name) => parse(vars[name]);
    const surface = colour("--sl-exam-surface");
    const tray = over(colour("--sl-exam-tray"), surface);
    const chosen = (ground) => over(colour("--sl-exam-accent-tint"), ground);
    const grounds = {
      tray,
      "chosen tray": chosen(tray),
      next: colour("--sl-exam-surface-next"),
      "chosen next": chosen(colour("--sl-exam-surface-next")),
      block: colour("--sl-exam-surface-subtle"),
      "chosen block": chosen(colour("--sl-exam-surface-subtle")),
    };
    const failing = [];
    for (const kind of kinds) {
      for (const [ground, behind] of Object.entries(grounds)) {
        const filled = over(colour(`--sl-exam-brick-${kind}-fill`), behind);
        // The lesson plan's ghost stands in an open lesson: a plain or the next one. So does a planned homework's
        // brick, the task's fill washed (homework-from-lesson-plan D3), and a running project's.
        const washed = ground === "tray" || ground === "next" ? [filled, over(colour("--sl-exam-brick-wash-past"), filled)] : [filled];
        for (const base of washed) {
          const top = over(colour("--sl-exam-brick-gloss"), base);
          const text = colour("--sl-exam-text");
          const worst = Math.min(contrast(text, base), contrast(text, top));
          if (worst < 4.5) failing.push(`${kind} on ${ground}${base === filled ? "" : " washed"}: ${worst.toFixed(2)}`);
        }
      }
    }
    // A kind's tag lets its brick show through (--sl-exam-tag-opacity): its letters still read on every brick and ground.
    // TECH and the red take the bricks' own tones (--sl-exam-brick-tag-*), PRES and EXE the palette's.
    const share = Number.parseFloat(vars["--sl-exam-tag-opacity"]) / 100;
    const tags = [["tech", "tech"], ["pres", "pres"], ["exe", "exe"], ["other", "other"]].map(([kind, brick]) => ({
      kind,
      brick,
      fill: [...parse(vars[`--sl-exam-brick-tag-${kind}`] ?? palette[`--sl-kind-${kind}`]).slice(0, 3), share],
      ink: parse(palette[`--sl-kind-${kind}-text`]),
    }));
    tags.push({ kind: "test", brick: "sitting", fill: [...colour("--sl-exam-surface-notice").slice(0, 3), share], ink: colour("--sl-exam-text") });
    for (const tag of tags) {
      for (const [ground, behind] of Object.entries(grounds)) {
        const under = over(colour(`--sl-exam-brick-${tag.brick}-fill`), behind);
        for (const base of [under, over(colour("--sl-exam-brick-gloss"), under)]) {
          const ratio = contrast(tag.ink, over(tag.fill, base));
          if (ratio < 4.5) failing.push(`${tag.kind} tag on ${ground}: ${ratio.toFixed(2)}`);
        }
      }
    }
    // A week's date and number, and a lesson's date and times, stand on the plain ground, the next lesson's and a cancelled one's.
    for (const [ground, behind] of [["plain", surface], ["next", grounds.next], ["cancelled", grounds.block]]) {
      for (const name of ["--sl-exam-text", "--sl-exam-text-quiet"]) {
        const ratio = contrast(colour(name), behind);
        if (ratio < 4.5) failing.push(`${name} on the ${ground} ground: ${ratio.toFixed(2)}`);
      }
    }
    // The boundary between two weeks (lesson-log-tasks D6) stands out from every ground a week row shows, at least 3:1 as a line.
    for (const [ground, behind] of [["surface", surface], ["next", grounds.next], ["cancelled", grounds.block]]) {
      const ratio = contrast(colour("--sl-exam-plan-week-rule"), behind);
      if (ratio < 3) failing.push(`week rule on ${ground}: ${ratio.toFixed(2)}`);
    }
    // "Now" and "Next lesson" stand on their lesson's ground, chosen or not, "Held" on any lesson's.
    for (const ground of ["next", "chosen next"]) {
      const now = contrast(colour("--sl-exam-now"), grounds[ground]);
      if (now < 4.5) failing.push(`now and next mark on ${ground}: ${now.toFixed(2)}`);
    }
    for (const ground of ["tray", "next", "block", "chosen next"]) {
      const held = contrast(colour("--sl-exam-held-text"), grounds[ground]);
      if (held < 4.5) failing.push(`held mark on ${ground}: ${held.toFixed(2)}`);
    }
    // planning-ui-foundations D11: on every brick, washed or under its gloss, the quiet text and a link read at
    // 4.5:1 and the grip at rest shows at 3:1; a link takes the brick's own ink - on the planning pages, whose bricks
    // lie flat, the theme's link colour, which reads on every ground there.
    assert.match(rule("#markdown-content .sl-exam .sl-exam-brick a:is(:link, :visited)"), /color:\s*inherit/);
    assert.match(rule("#markdown-content .sl-exam.sl-exam-curriculum .sl-exam-brick a"), /color:\s*var\(--sl-exam-accent\)/);
    for (const [ground, behind] of [["surface", surface], ["next", grounds.next], ["cancelled", grounds.block]]) {
      const ratio = contrast(colour("--sl-exam-accent"), behind);
      if (ratio < 4.5) failing.push(`flat link on ${ground}: ${ratio.toFixed(2)}`);
    }
    const grip = Number.parseFloat(rule(".sl-exam-brick .sl-exam-drag-handle").match(/opacity:\s*([\d.]+)/)[1]);
    for (const kind of kinds) {
      for (const [ground, behind] of Object.entries(grounds)) {
        const filled = over(colour(`--sl-exam-brick-${kind}-fill`), behind);
        const washed = ground === "tray" || ground === "next" ? [filled, over(colour("--sl-exam-brick-wash-past"), filled)] : [filled];
        for (const base of washed.flatMap((each) => [each, over(colour("--sl-exam-brick-gloss"), each)])) {
          for (const [what, ink] of [["quiet text", colour("--sl-exam-brick-quiet")], ["link", colour("--sl-exam-text")]]) {
            const ratio = contrast(ink, base);
            if (ratio < 4.5) failing.push(`${what} on ${kind} on ${ground}: ${ratio.toFixed(2)}`);
          }
          const shown = contrast(over([...colour("--sl-exam-text").slice(0, 3), grip], base), base);
          if (shown < 3) failing.push(`grip on ${kind} on ${ground}: ${shown.toFixed(2)}`);
        }
      }
    }
    // planning-quiet-editing D3: the held box on a brick - its edge in the brick's quiet ink, ticked or not - stands
    // out at 3:1 from the brick under it and from its own inside; its ✓, in the held green, reads at 4.5:1 inside it.
    assert.match(rule(".sl-exam-brick > .sl-exam-held-toggle"), /border-color:\s*var\(--sl-exam-brick-quiet\)/);
    assert.ok(!css.includes(".sl-exam-brick > .sl-exam-held-toggle.is-held {"), "a ticked box keeps the brick's edge");
    // D8: the note's offer and placeholder take the brick's quiet ink; the offer stands in the brick, on its fill over the page.
    assert.match(rule(".sl-exam-item-note::placeholder,\n.sl-exam-plan-note-field::placeholder"), /color:\s*var\(--sl-exam-brick-quiet\)/);
    for (const kind of kinds) {
      const offer = over(colour(`--sl-exam-brick-${kind}-fill`), surface);
      const ratio = contrast(colour("--sl-exam-brick-quiet"), offer);
      if (ratio < 4.5) failing.push(`note offer on ${kind}: ${ratio.toFixed(2)}`);
      for (const [ground, behind] of Object.entries(grounds)) {
        const filled = over(colour(`--sl-exam-brick-${kind}-fill`), behind);
        for (const base of [filled, over(colour("--sl-exam-brick-gloss"), filled)]) {
          const ratio = Math.min(contrast(colour("--sl-exam-brick-quiet"), base), contrast(colour("--sl-exam-brick-quiet"), surface));
          if (ratio < 3) failing.push(`held box on ${kind} on ${ground}: ${ratio.toFixed(2)}`);
        }
      }
    }
    // planning-page-insights: a page that is gone is counted in a block's head and above the semesters; a semester's year,
    // a block's open items, a page's blocks in the picker and what a folder left out read in the page's quiet ink.
    for (const selector of [".sl-exam-block-count.is-gone,\n.sl-exam-curricula-gone,\n.sl-exam-curriculum-gone > strong"]) assert.match(rule(selector), /color:\s*var\(--sl-exam-error\)/);
    for (const selector of [".sl-exam-plan-semester-years", ".sl-exam-plan-unplanned-in", ".sl-exam-picker-in-use"]) assert.match(rule(selector), /color:\s*var\(--sl-exam-text-quiet\)/);
    for (const [ground, behind] of [["surface", surface], ["block", grounds.block]]) {
      for (const name of ["--sl-exam-error", "--sl-exam-text-quiet"]) {
        const ratio = contrast(colour(name), behind);
        if (ratio < 4.5) failing.push(`${name} on the ${ground}: ${ratio.toFixed(2)}`);
      }
    }
    // planning-page-insights D4: "New" and "Changed" and what they tell take the text's ink, on every brick (above) and,
    // on a week's note, on the page.
    for (const selector of [".sl-exam-change-mark", ".sl-exam-change-told"]) assert.match(rule(selector), /[^-]color:\s*var\(--sl-exam-text\)/);
    for (const [ground, behind] of [["surface", surface], ["next", grounds.next], ["block", grounds.block]]) {
      const ratio = contrast(colour("--sl-exam-text"), behind);
      if (ratio < 4.5) failing.push(`change mark on ${ground}: ${ratio.toFixed(2)}`);
    }
    const tick = contrast(colour("--sl-exam-held-text"), surface);
    if (tick < 4.5) failing.push(`held box's tick: ${tick.toFixed(2)}`);
    // D4: a past lesson's count of entries not checked off, in the text's ink on a lesson's plain ground, chosen or not.
    assert.match(rule(".sl-exam-plan-unchecked"), /color:\s*var\(--sl-exam-text\)/);
    for (const ground of ["tray", "chosen tray"]) {
      const ratio = contrast(colour("--sl-exam-text"), grounds[ground]);
      if (ratio < 4.5) failing.push(`not checked off on ${ground}: ${ratio.toFixed(2)}`);
    }
    // A placeholder stands in a field, the quiet ink of the page and of a brick alike.
    for (const name of ["--sl-exam-text-quiet", "--sl-exam-brick-quiet"]) {
      const ratio = contrast(colour(name), colour("--sl-exam-surface-field"));
      if (ratio < 4.5) failing.push(`placeholder in ${name} on a field: ${ratio.toFixed(2)}`);
    }
    // A field's border tells it from the block and the lesson it stands on, and from its own inside: 3:1.
    for (const [ground, behind] of [["field", colour("--sl-exam-surface-field")], ["surface", surface], ...Object.entries(grounds)]) {
      const ratio = contrast(colour("--sl-exam-border-field"), behind);
      if (ratio < 3) failing.push(`field border on ${ground}: ${ratio.toFixed(2)}`);
    }
    assert.deepEqual(failing, []);
  });
}
