## Context

See proposal.md for the motivation. What shapes the approach:

- `PoolView` (`exam/client/pool.js`) keeps the choice in `this.chosen`, a set that survives changing the category, the search and the filters. Gathering over several units therefore already works. Only choosing in bulk and looking over the choice are missing.
- `drawList` narrows the loaded questions to a type in the browser. What is displayed is thus known only to the client.
- `listQuestions` sorts by `c.position, c.id, q.position, q.id`. `c.position` is the order among siblings, so the first subcategories of all topics come before the second ones.
- A question row shows how often it was used in total. Which class it was is only in the preview.

## Goals / Non-Goals

**Goals:**
- A repetition on one unit takes three steps: choose the category, add all displayed, create the test.
- A range test takes one such step per unit or topic, with the result visible before the test is created.

**Non-Goals:**
- Choosing n random questions per unit. Worth a later change once the units are filled.
- Choosing several categories in the tree at once. Accumulating covers it.
- Linking decks and categories in the database, or creating categories from the corpus automatically. The name is the link.
- Writing the missing questions.

## Decisions

**D1 - "Add all displayed" acts on the drawn rows.** It takes exactly the questions `drawList` shows, after category, search, type, retired and unreviewed filters. Left out are retired questions, which a test never takes, and free-text questions while the form is set to online, as their rows have no box either. The button carries the number it would add, so the effect is known before the click. When all of them are chosen already, the button turns into "Remove all displayed (n)". One button that changes its meaning keeps the bar short. The button also works when choosing for a group of a test on paper.
*Alternative:* a box in the table's head. Rejected: less discoverable, and Gerald asked for a button.

**D2 - The order of the chosen questions.** Added questions join the set in the order displayed, so after D4 a test follows the tree within each addition. Questions already chosen keep their place.

**D3 - "Only chosen" is a view, not a further filter.** While it is on, the list shows every chosen question regardless of category, search and type. Combined with the category it would answer the wrong question ("which of these" instead of "what is in my test"). Choosing a category or typing a search switches it off. Unchoosing a row in this view keeps the row until the list is drawn again, so a wrong click can be taken back. The questions come from the unfiltered list, read once when the view is switched on.

**D4 - Tree order on the server.** `listQuestions` sorts by the category's path of positions from the root, then the question's position. The categories are read for `categoryPaths` anyway, so the sort happens there in JavaScript. A category's own questions come before those of its subcategories. Browser and MCP share the function.

**D5 - Use in this class.** `GET /pool/questions?course=<id>` adds `usedInClassOn` to each question: the latest date of a test of any course of that course's class, or null. The course goes through the same access check as every other course request, so a teacher learns nothing about a class they do not see (class-bound-teachers D9). The row shows it as text ("in 4BHIF on 14.12.2026"). Nothing is hidden or refused, since repeating is wanted.
*Alternative:* a filter "not used in this class". Left out, as repeating is the decided case.

**D6 - The data move goes over MCP, after the review of `mapping.md`.** `manage_category` creates the categories in order, as new ones land last among their siblings. `set_question_state` moves the questions per unit, all or nothing. Emptied categories are deleted from the leaves up. Safe for tests:
- `moveQuestion` raises the question's version but leaves its content alone.
- A written test holds its own copy, and `changedInPool` compares type, names, texts and answers only, so no test is marked as changed.
- The review mark is kept.

*As carried out on 2026-12-15:* not over MCP but with a script in the container that calls the same functions (`createCategory`, `moveQuestion`, `deleteCategory`) in one transaction, tried on a copy first. `manage_category` answers the whole tree on every call, which about 140 calls made impractical. The script compared the hashes of all other tables before and after.

**D7 - Names.** A unit's category is `(NN) <Title>`, below `<Topic>`, below `<year>` (`POSE 3`, `WMC 4`, `WMC 5`). With two decks in one unit the title covers both. German and English names are equal, because the corpus names are English. The unit number is the link to the decks and is what the skill looks for. A unit has a category if it has a deck, a technology deck or an exercise that teaches something of its own. Setup instructions, homework, projects and tests have none.

## Risks / Trade-offs

- [107 categories, over half of the units empty at first, make the tree long] → The tree folds per topic and shows the counts.
- [A unit is renumbered later] → Rename the category. The conventions of the follow-up change name this step.
- [A colleague adds questions to an old category during the move] → Deleting a category that holds a question is refused, so nothing is lost. Such questions are then moved by hand.
- [A wrong assignment] → Moving is reversible. The old category of every question is recorded in `mapping.md`.

## Migration Plan

1. Implement, release and merge to secureLectures. No schema change, so rolling back is deploying the previous version.
2. Gerald reviews `mapping.md`.
3. Copy the database on babylon5, then move the data over MCP and verify the counts.
