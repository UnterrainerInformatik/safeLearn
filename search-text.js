/**
 * What a search result quotes, as the text a reader would read on the page
 * (`corpus-search`): the marks of headings, emphasis, code, links, embeds,
 * comments, callouts and directives go, the words stay. HTML stays as it is
 * written; the page shows the passage as text and interprets none of it.
 *
 * Works on a passage that was already cut out, so a construct may begin before
 * it or end after it: a half link leaves its words, a half embed nothing.
 */

/** Opens or closes a fenced code block. */
const fence = /^ {0,3}(?:>\s*)*(?:```|~~~)/;

/** Whether a fenced code block is open at `offset` of `text`. */
export function insideFence(text, offset) {
  const lines = text.slice(0, offset).split("\n");
  // The line the offset stands in counts only as far as it is a fence already.
  return lines.filter((line) => fence.test(line)).length % 2 === 1;
}

/** The words of an inline passage without code spans. */
function inlineText(text) {
  return (
    text
      // Embeds and images show no words.
      .replace(/!\[\[[^\]\n]*(?:\]\]|\]?$)/g, "")
      .replace(/!\[[^\]\n]*\]\([^)\n]*(?:\)|$)/g, "")
      // Links leave what they are called.
      .replace(/\[\[[^\]\n|]*\|([^\]\n]*)(?:\]\]|\]?$)/g, "$1")
      .replace(/\[\[([^\]\n]*)(?:\]\]|\]?$)/g, "$1")
      .replace(/\[([^\]\n]*)\]\([^)\n]*(?:\)|$)/g, "$1")
      // Directives of a deck and of columns; comments cut in two.
      .replace(/##(?:fragment|side-by-side-start|side-by-side-end|separator)(?![\w-])/g, "")
      .replace(/%%/g, "")
      // Emphasis: a mark that touches a word, so `a * b` and `snake_case` stay.
      .replace(/==\p{Extended_Pictographic}?\uFE0F?/gu, "")
      .replace(/\*\*|~~/g, "")
      .replace(/(?<![\p{L}\p{N}_])__?(?=[^\s_])|(?<=[^\s_])__?(?![\p{L}\p{N}_])/gu, "")
      .replace(/(?<![\p{L}\p{N}*])\*(?=[^\s*])|(?<=[^\s*])\*(?![\p{L}\p{N}*])/gu, "")
  );
}

/** One line outside a code block. */
function lineText(line) {
  const text = line
    .replace(/^\s*(?:>\s?)+/, "")
    .replace(/^\s*\[!([^\]\n]*)\][-+]?\s*/, "")
    .replace(/^\s*#{1,6}(?=\s|$)/, "")
    .replace(/\s\^[\w-]+\s*$/, "")
    // The line between a table's head and its rows.
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+(?:\s*:?-+:?\s*)?$/, "");
  // Code spans keep what stands in them; an unpaired mark goes alone.
  return text
    .split(/(``+.+?``+|`[^`\n]+`)/)
    .map((part, index) => (index % 2 === 1 ? part.replace(/^`+|`+$/g, "") : inlineText(part).replace(/`+/g, "")))
    .join("");
}

/** `passage`, cut out of a document, as plain words on one line. `fenced` says it begins inside a code block. */
export function readableText(passage, fenced = false) {
  let inFence = fenced;
  const lines = passage.split("\n").map((line, index) => {
    if (fence.test(line)) {
      inFence = !inFence;
      return "";
    }
    if (inFence) return line;
    // The passage may begin inside a link: `…name|words]]`, `…words](target)`.
    const whole = index === 0 ? line.replace(/^[^[\]\n]*?\|?([^[\]|\n]*)\]\]/, "$1").replace(/^([^[\]\n]*)\]\([^)\n]*\)/, "$1") : line;
    return lineText(whole);
  });
  return lines.join(" ").replace(/\s+/g, " ").trim();
}
