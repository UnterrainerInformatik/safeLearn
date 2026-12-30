/**
 * What a curriculum's page computes of its test slides (`slide-tests`, design
 * D3, D10), from the items the page holds, so it follows every tick and every
 * mark without asking the server: which competences are still open, what a
 * test of a presentation would assess, and the presentations still to assess,
 * grouped by the open competences they share. No DOM, no texts.
 */

/** The ids an item carries: its own and, for an online test, those of its presentations. */
const carried = (item) => [...(item.competences ?? []), ...(item.derivedCompetences ?? [])];

/** Whether an item is graded work for a competence: planned graded work, an online test, or a test slide. */
export const assesses = (item) => Boolean(item.graded) || item.testRequired === true;

/** The ids of `competences` no graded work and no test slide among `items` carries, as a set. */
export function openCompetenceIds(competences, items) {
  const assessed = new Set(items.filter(assesses).flatMap(carried));
  return new Set(competences.map((competence) => competence.id).filter((id) => !assessed.has(id)));
}

/** The ids a test of the presentation `item` would assess that nothing assesses yet, in the item's order; none for a test slide and any other item. */
export function testHintOf(item, open) {
  return item.testRequired === false ? (item.competences ?? []).filter((id) => open.has(id)) : [];
}

/**
 * The presentations still to assess (D10). `blocks` are the curriculum's in
 * order, each with its items. Answers `{ open, groups, questionless, loose }`:
 *
 * - `open`: the ids of the open competences, in the curriculum's order;
 * - `groups`: `[{ competences: [id], slides: [{ item, block, open: [id] }] }]`,
 *   the presentations that are no test slide and carry an open competence,
 *   each page once at its first item, those that share an open competence in
 *   one group and so those joined through a third; groups and slides in the
 *   curriculum's order, a group's competences in the competences' order;
 * - `questionless`: `[{ item, block }]`, the test slides without a question
 *   set, each page once;
 * - `loose`: the ids of the open competences no presentation carries.
 */
export function stillToAssess(competences, blocks) {
  const items = blocks.flatMap((block) => block.items);
  const open = openCompetenceIds(competences, items);
  const order = competences.map((competence) => competence.id);
  const inOrder = (ids) => order.filter((id) => ids.has(id));
  const seen = new Set();
  const slides = [];
  const questionless = [];
  for (const block of blocks) {
    for (const item of block.items) {
      if (item.kind !== "page" || item.testRequired === undefined || seen.has(item.path)) continue;
      seen.add(item.path);
      if (item.testRequired) {
        if (item.questions === 0) questionless.push({ item, block });
        continue;
      }
      const hint = testHintOf(item, open);
      if (hint.length > 0) slides.push({ item, block, open: inOrder(new Set(hint)) });
    }
  }
  // Slides joined by a shared open competence, directly or through another slide.
  const group = slides.map((_, index) => index);
  const find = (index) => (group[index] === index ? index : (group[index] = find(group[index])));
  const first = new Map();
  slides.forEach((slide, index) => {
    for (const id of slide.open) {
      if (first.has(id)) group[find(index)] = find(first.get(id));
      else first.set(id, index);
    }
  });
  const groups = new Map();
  slides.forEach((slide, index) => {
    const root = find(index);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(slide);
  });
  const listed = new Set(slides.flatMap((slide) => slide.open));
  return {
    open: inOrder(open),
    groups: [...groups.values()].map((list) => ({ competences: inOrder(new Set(list.flatMap((slide) => slide.open))), slides: list })),
    questionless,
    loose: inOrder(open).filter((id) => !listed.has(id)),
  };
}
