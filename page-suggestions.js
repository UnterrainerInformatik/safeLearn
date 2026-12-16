/**
 * Which page a dead wiki link may have meant (`corpus-references`): a page is
 * renamed, and links written outside Obsidian keep the old name. The old name
 * usually lives on in words of the new file name or in the page's title, so
 * both are compared with it, word by word. Nothing is certain about the
 * result; it is offered, never applied.
 *
 * Nothing here knows about the corpus or a request.
 */

/** How alike a page has to be to be offered, from 0 to 1, and how many are. */
const leastLikeness = 0.5;
const mostSuggestions = 5;

/** A unit's number or a kind in parentheses: what a renaming adds to a name, so it says nothing about the old one. */
const addedParts = /\((?:\d{1,3}|[A-Z]{2,6})\)/g;

/** The end of an attachment's name; a missing picture or PDF is never a page. */
const attachmentPattern = /\.[a-z][a-z0-9]{1,4}$/i;

/** The lower-case words and numbers of `text`, each once; a number's leading zeros do not count. */
function wordsOf(text) {
  const words = text.normalize("NFC").replace(addedParts, " ").toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? [];
  return new Set(words.map((word) => word.replace(/^0+(?=\d)/, "")));
}

/**
 * Answers a function `name => [page, …]` over `pages`, each `{ page, title }`
 * with `page` its path and `title` its first heading or null. The function
 * answers at most five paths, the likeliest first, and none when nothing is
 * alike enough. A rare word says more than one half the corpus shares.
 */
export function createPageSuggester(pages) {
  let readings = null;
  const weights = new Map();

  function read() {
    readings = pages.map(({ page, title }) => {
      const fileName = page.split("/").pop().replace(/\.md$/, "");
      return { page, texts: [fileName, title].filter(Boolean).map(wordsOf) };
    });
    const pagesWith = new Map();
    for (const { texts } of readings) {
      for (const word of new Set(texts.flatMap((words) => [...words]))) pagesWith.set(word, (pagesWith.get(word) ?? 0) + 1);
    }
    for (const [word, count] of pagesWith) weights.set(word, Math.log(1 + readings.length / count));
  }
  const weightOf = (words) => [...words].reduce((sum, word) => sum + (weights.get(word) ?? Math.log(1 + readings.length)), 0);

  return (name) => {
    if (attachmentPattern.test(name)) return [];
    if (readings === null) read();
    const wanted = wordsOf(name);
    const total = weightOf(wanted);
    if (total === 0) return [];
    const likenessTo = (words) => (2 * weightOf([...words].filter((word) => wanted.has(word)))) / (total + weightOf(words));
    return readings
      .map(({ page, texts }) => ({ page, likeness: Math.max(...texts.map(likenessTo)) }))
      .filter(({ likeness }) => likeness >= leastLikeness)
      .sort((a, b) => b.likeness - a.likeness || (a.page < b.page ? -1 : 1))
      .slice(0, mostSuggestions)
      .map(({ page }) => page);
  };
}
