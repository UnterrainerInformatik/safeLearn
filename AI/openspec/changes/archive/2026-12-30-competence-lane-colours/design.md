## Context

`CompetenceTicks` (`exam/client/competences.js`) draws the head and one cell per competence beside each brick; groups by legal competence are told apart by a hairline. `DESIGN.md` demands a `--sl-exam-*` token with a dark value for every colour.

## Decisions

- **D1. Six hues, given by the group's place.** Group `n` takes hue `(n - 1) mod 6` of six new tokens `--sl-exam-lane-1` to `-6`, each with a dark value. Six never repeat between neighbours, and a group keeps its hue while the page is open. Nothing is stored; moving a legal competence recolours.
- **D2. A ground, not a fill.** The tint is light enough that a tick box, a derived tick, the counts of a block's head and the red and yellow marks keep a contrast of at least 4.5:1 for text and 3:1 for the boxes, in both modes. All columns of one group share one tint; no shades within a group, the labels tell the columns apart.
- **D3. The whole lane.** The ground runs through the head, the cells of every item, rows without boxes (texts, dividers) and a folded block's counts, so a lane reads as one band from top to bottom. The gap between blocks stays plain.
- **D4. Neutral where there is no legal competence.** The last group `–.` and a curriculum without legal competences have no tint.
- **D5. The narrow control.** In the list the narrow control opens, the name of each legal competence carries a small swatch of its hue; the columns do not exist there.
- **D6. Firefox.** The layout is measured in Firefox as well (`gerald-uses-firefox`).

## Risks

- A tint over 24 columns can look loud: the tokens are chosen with `impeccable` on the real page with 4, 12 and 24 competences.
