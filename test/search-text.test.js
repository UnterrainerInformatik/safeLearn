import test from "node:test";
import assert from "node:assert/strict";

import { insideFence, readableText } from "../search-text.js";

// The passage a search result quotes, as text (`corpus-search`, "A result's
// text is shown without markup").

for (const [what, source, shown] of [
  ["a heading", "before\n## Caption\nThis is a sample text", "before Caption This is a sample text"],
  ["a passage cut inside a wikilink", "e|the target]] \n## Caption", "the target Caption"],
  ["a passage cut inside a wikilink without words of its own", "get]]\n## Tests for inline-permissions", "get Tests for inline-permissions"],
  ["a passage cut inside a link", "docs](https://example.org/a) and more", "docs and more"],
  ["a passage that ends inside a link", "see [the docs](https://exam", "see the docs"],
  ["a passage that ends inside an embed", "see ![[pictures/one", "see"],
  ["emphasis", "**bold**, *slanted*, __strong__, _soft_ and ~~gone~~", "bold, slanted, strong, soft and gone"],
  ["marks that are no emphasis", "a * b, snake_case and 2 ** 3 `x**y`", "a * b, snake_case and 2 3 x**y"],
  ["code", "call `em.persist()` and ``a`b``", "call em.persist() and a`b"],
  ["a wikilink", "[[(04) JPA]] and [[page|its name]]", "(04) JPA and its name"],
  ["a link", "[the docs](https://example.org)", "the docs"],
  ["an embed and an image", "a ![[pic.png|200]] b ![alt](x.png) c", "a b c"],
  ["a comment cut in two", "end of it %% after", "end of it after"],
  ["a callout", "> [!NOTE]- Take care\n> of **this**", "Take care of this"],
  ["directives", "one ##fragment\n##side-by-side-start\ntwo\n##separator\nthree\n##side-by-side-end", "one two three"],
  ["a highlight", "==marked== and ==🔴red==", "marked and red"],
  ["a table's rule", "| a | b |\n| --- | :-: |\n| 1 | 2 |", "| a | b | | 1 | 2 |"],
  ["a tag", "the <b>element</b> stays", "the <b>element</b> stays"],
  ["a code block", "text\n```sh\n# install **now**\n```\n# Next", "text # install **now** Next"],
]) {
  test(`${what} is quoted as text`, () => assert.equal(readableText(source), shown));
}

test("a passage that begins inside a code block keeps the code's marks", () => {
  const text = "a\n```sh\n# one\n# two\n```\n# Three";
  const from = text.indexOf("# two");
  assert.equal(insideFence(text, from), true);
  assert.equal(readableText(text.slice(from), insideFence(text, from)), "# two Three");
  assert.equal(insideFence(text, text.indexOf("# Three")), false);
});
