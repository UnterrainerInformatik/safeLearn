## Context

`gradeTone(grade)` in `exam/client/row-tone.js` maps a grade to one of the shared tones (`good` for 1 and 2, `bad` for 5, none otherwise). Every grade-coloured element takes its colour from it: `data-tone` on rows (sheet, record, results, scale) and on the evaluation's bars, `data-grade-tone` on the attendance page's name cells and seats. `css/exam.css` defines each tone as two variables, a stripe colour and a tint (`--sl-exam-tone-*`, `--sl-exam-tone-*-bg`), in light and dark mode. The same `good` and `bad` tones also colour things that are not grades (a test's state, a submitted participant, the live view's flags).

## Goals / Non-Goals

**Goals:** five distinct grade colours wherever the grade colours appear, in light and dark mode.

**Non-Goals:** changing the non-grade tones; colouring the live view's clean-share bar; any server change.

## Decisions

**D1 – Five grade tones of their own.** `gradeTone` returns `grade-1` … `grade-5` instead of `good`/`bad`/none. Changing `good`/`bad` would recolour test states and statuses; new tone names keep them apart. `setTone` and `data-grade-tone` take the new names unchanged.

**D2 – Colours.** Stripe / tint, light mode: 1 `#43a047` / `#e8f5e2`, 2 `#1b5e20` / `#c9e3ca`, 3 `#a68500` / `#fcf3c8`, 4 `#d35400` / `#fde2cc`, 5 `#c0392b` / `#fbe3e0` (red as today). Every stripe, bar and frame colour reaches 3:1 against the light page, as the evaluation's bars must; a pure light green or yellow does not, so the lightness of 1 and 3 shows in their tints and in dark mode. Dark mode: 1 `#9be58a` / `#2a4224`, 2 `#4caf50` / `#173319`, 3 `#e8c547` / `#3e3510`, 4 `#f0913a` / `#47290e`, 5 `#ef6b5b` / `#4a1f1b`. The light green is the lighter, brighter hue and the dark green the deeper one, in both modes; the text stays the page's text colour on every tint.

**D3 – Grades without a colour are gone.** A 3 and a 4 are coloured now; only a missing grade stays neutral. A project's `+`/`−` mark has no grade and stays neutral.

## Risks / Trade-offs

- [Light and dark green tints are close] → the stripes differ clearly, and the grade is always shown as text beside the colour.
- [More coloured rows make the sheet busier] → tints stay pale; the marked row's highlight still wins over them.
