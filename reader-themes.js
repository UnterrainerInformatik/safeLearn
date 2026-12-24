/**
 * The themes and colour schemes of the reader (`reader-themes`): their names,
 * and how a stored choice is read. A theme is a set of values under
 * `html[data-sl-theme="<name>"]` plus a stylesheet of its own; how one is added
 * is written in docs-development.md. It also gives the colour families of the
 * courses' subjects (`reader-course-colours`), whose names are in
 * exam/subject-colours.js.
 */

/** The themes this instance ships, the default first: `[name, label]`. */
export const themes = Object.freeze([["tabellenbuch", "Tabellenbuch"]]);

/** The colour schemes by the number the preference `dm` stores. */
export const schemes = Object.freeze(["light", "dark", "system"]);

/** A stored `th` as a theme of this instance; anything else is no choice. */
export function themeOf(stored) {
  return themes.some(([name]) => name === stored) ? stored : themes[0][0];
}

/** A stored `dm` as 0, 1 or 2; anything else is light, as without a choice. */
export function schemeOf(stored) {
  const value = Number(stored);
  return schemes[value] === undefined ? 0 : value;
}

/** How many colours the numbered folders share (css/tokens.css, `--sl-topic-*`). */
const topicColours = 8;

/** The colour of a folder at `position`, 1 to 8, repeating after eight. */
export function topicOf(position) {
  return ((((position - 1) % topicColours) + topicColours) % topicColours) + 1;
}
