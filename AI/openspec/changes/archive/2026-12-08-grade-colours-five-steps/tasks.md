## 1. Tones

- [x] 1.1 `gradeTone` in `exam/client/row-tone.js` returns `grade-1` … `grade-5`, none without a grade; update its doc comment and the one in `exam/client/live.js`
- [x] 1.2 In `css/exam.css`, add the five grade tones' stripe and tint variables for light and dark mode, `[data-tone="grade-N"]` rules, and the `data-grade-tone` frame rules for all five
- [x] 1.3 Check that nothing else styles grades through `good`/`bad` (evaluation bars, scale, seat cards)

## 2. Checks and docs

- [x] 2.1 Update `test/exam-row-tone.test.js` and the colour assertions in `test/exam.test.js` (sheet rows, scale, evaluation, attendance frames)
- [x] 2.2 Update `docs-exam-module.md` where it names the grade colours
- [x] 2.3 Look at the sheet, the scale and the evaluation in light and dark mode
- [x] 2.4 Run the targeted checks, then the full `npm test` once
