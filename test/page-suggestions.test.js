/**
 * The pages offered for a dead wiki link (`corpus-references`): found by the
 * words of their name or title after a renaming, the likeliest first, none
 * for a picture or a name nothing resembles.
 *
 * No browser, no login, no server.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createPageSuggester } from "../page-suggestions.js";

const suggest = createPageSuggester([
  { page: "TOPICS/POSE 3/Java (10) Regular Expressions (PRES).md", title: "Java Regular Expressions" },
  { page: "TOPICS/POSE 3/Java (10) Regular Expressions (EXE).md", title: "Ex - Java Regular Expressions" },
  { page: "TOPICS/POSE 3/Java (06) Collections (PRES).md", title: "Java Collections" },
  { page: "TOPICS/WMC 4/JPA (04) AlpinNetz (PROJ).md", title: "AlpinNetz" },
  { page: "TOPICS/WMC 5/Security (03) TLS with Quarkus (PRES).md", title: "Quarkus Security - TLS" },
  { page: "TOPICS/WMC 4/Übungen (02) Prüfung.md", title: null },
]);

test("a renamed page is found by its name and its title, the likeliest first", () => {
  assert.deepEqual(suggest("Ex - Java Regular Expressions"), ["TOPICS/POSE 3/Java (10) Regular Expressions (EXE).md", "TOPICS/POSE 3/Java (10) Regular Expressions (PRES).md"]);
  assert.equal(suggest("Project-AlpinNetz")[0], "TOPICS/WMC 4/JPA (04) AlpinNetz (PROJ).md");
  assert.equal(suggest("Quarkus Security - TLS")[0], "TOPICS/WMC 5/Security (03) TLS with Quarkus (PRES).md", "by the title");
  assert.equal(suggest("Prüfung Übungen".normalize("NFD"))[0], "TOPICS/WMC 4/Übungen (02) Prüfung.md", "umlauts written either way");
});

test("nothing is offered for an unlike name, an attachment or a name without words", () => {
  for (const name of ["Nowhere", "Java Regular Expressions.png", "Handout - Java Collections.pdf", "---", ""]) assert.deepEqual(suggest(name), [], name);
  assert.deepEqual(createPageSuggester([])("Java"), []);
});

test("at most five pages are offered", () => {
  const many = createPageSuggester(Array.from({ length: 9 }, (_, index) => ({ page: `${index}/Basics.md`, title: null })));
  assert.equal(many("Basics").length, 5);
});
