## 1. Clean share

- [x] 1.1 In `exam/client/live.js` replace `focusFigures` with `cleanFigures`: `awayMs` as before (incl. running absence), `suspectMs` = away + `hiddenMs` + `outMs` + `slowMs`, `share` clamped to [0, 1], `cleanMs` = elapsed − suspectMs (≥ 0) (design D1)
- [x] 1.2 `fillFocus` shows the clean share in bar and percentage, keeps `focusText` beside it, keeps `focusLevel` thresholds (98 % / 70 %); meter `aria-label` via `exam.live.cleanShare`
- [x] 1.3 Refill the clean cell whenever a beat or `suspicious` update changes `hiddenMs`, `outMs` or `slowMs` (today only focus events refill it), so the bar follows those figures

## 2. Order

- [x] 2.1 `orderKey` returns the clean share (`Infinity` for not started); `sort` orders by status rank, then key ascending, then name order (design D2)
- [x] 2.2 Update the comment above `statusRank` to the new order

## 3. Explanations on mouse-over

- [x] 3.1 Add `exam.live.columnClean`, `exam.live.cleanShare`, `exam.live.cleanOf` and the `exam.live.explain.*` keys (headers, figures, legend; design D3) to `i18n/en.json` and `i18n/de.json` with identical keys; remove `columnInFocus`, `inFocusShare`, `netInFocus`
- [x] 3.2 Table head: every `th` gets its explanation as `title` and the class `sl-exam-explained`; the header "In focus" becomes "Clean"
- [x] 3.3 Clean cell: `title` = concrete figure (clean time of elapsed) plus explanation; focus-log span gets its own `title`
- [x] 3.4 Suspicious cell: each sign span (`tampered`, `hidden`, `out`, `unavailable`, `silent`) gets its own `title`
- [x] 3.5 Tick cell: share and "Tickrate Down!" get their own `title`; status, time-left, browser and refused cells get theirs; legend entries get theirs
- [x] 3.6 `flagRow` keeps `data-flag` and no longer sets `tr.title` (design D4)
- [x] 3.7 `css/exam.css`: `.sl-exam-explained` (`cursor: help`, dotted underline for headers and legend entries; `cursor: help` only on figures)

## 3b. Grade after submission

- [x] 3b.1 `exam/live.js`: `participantFrom` gets the scale and adds `score`, `questionCount` and `grade` (via `gradeFor`, as in `resultView`) for submitted participants, `null` otherwise; `liveSnapshot`/`liveParticipant` read the scale once (design D5)
- [x] 3b.2 The view for the class strips `score`, `questionCount` and `grade` (extend `withoutNoteOnScreen`)
- [x] 3b.3 `exam/client/live.js`: new column "Grade" after "Status" (header with explanation), cell shows the grade or "–", tooltip "points / total"; refilled on every participant change
- [x] 3b.4 i18n keys `exam.live.columnGrade`, `exam.live.gradePoints`, `exam.live.explain.grade` in both languages

## 3c. Red "right now" tint

- [x] 3c.1 `exam/live.js`: `participantFrom` adds `nowHidden`, `nowOut`, `nowSlow` from `beat_hidden`/`beat_out`/`beat_slow` (false unless writing); `liveSilence` adds `now` per writing username (design D6)
- [x] 3c.2 `exam/client/live.js`: `flagNow(tr, participant)` sets/removes `data-now` on every participant change and in `silence()` from `now`
- [x] 3c.3 `css/exam.css`: `tr[data-now="1"]` gets the `bad` tint, no animation; the legend gets a red entry (`exam.live.legendNow` + `exam.live.explain.legendNow`, both languages)

## 3d. Seating plan: storage and API

- [x] 3d.1 Migration `exam/migrations/027-seating-plan.sql`: `seating_plan`, `seating_bench`, `seating_seat` with closed-year triggers (design D7)
- [x] 3d.2 `exam/seating.js`: read the plan (ignoring left students, listing roster students without a seat), create with the default 4 × 5 layout, delete, add/move/remove bench (bounds and overlap check), place/swap/unseat a student, each in one transaction, answering the whole plan
- [x] 3d.3 `exam/routes-seating.js` registered in `exam/index.js`: the routes of design D8 behind the class scope (`seen`). Photo versions only with `student-images`, a closed year refused like other year records
- [x] 3d.4 `class-roster`: leaving a class needs no extra step (D7, ignored on read). Deleting a class cascades

## 3e. Seating plan: editor, popup, live

- [x] 3e.1 `exam/client/seating.js`: grid component (12 × 9, front marked, benches, seats, side list), read-only and editable modes, photo switch (with role only, `localStorage`)
- [x] 3e.2 Drag and drop with pointer events: bench to free cells, student to seat (swap) or to the side list. One request per drop, redraw from the answer, error message on refusal (design D9). Buttons to add a bench and to remove one
- [x] 3e.3 Editable plan page (`/exam/classes/:id/seating`, `teacherShell`), linked from the class page. "Create seating plan" for a class without one, "Delete" with a second click
- [x] 3e.4 "Seating plan" button in the bar whenever a class is chosen (`exam/bar.js`) and in the live view; `<dialog>` popup, read-only, search field with focus, highlight and dim by the shared name matcher, Esc and backdrop close, link to the editable plan, "create" offer without a plan (design D10)
- [x] 3e.5 Live view: list/plan switch (`localStorage`), seats decorated with status colour, clean-share bar, grade, amber mark and red tint from the same updates as the rows. Participants without a seat in the side list, non-participants dimmed, explanations on hover
- [x] 3e.6 i18n keys for all seating texts in `de.json` and `en.json` (same keys); CSS for grid, benches, seats, drag states, popup and live seats in `css/exam.css`, light and dark

## 4. Tests

- [x] 4.1 `test/exam.test.js`: adapt the row-colour check (no `tr.title` anymore; signs' `title`s instead)
- [x] 4.2 Adapt the order checks (around "Hidden by timing counts for the order" / "Full screen and tick rate count for the order") to equal elapsed time, and add the scenario "A short attempt that was mostly suspicious comes first"
- [x] 4.3 New check: out of full screen 2 of 10 minutes → bar 80.0 %, focus log "never left"; all four categories → 70.0 % yellow; clean → 100.0 % green
- [x] 4.4 New check: every `th` of the live table and every sign span carries a non-empty `title`, in German for a German session
- [x] 4.5 New checks: a submitted participant's row shows the grade with points in the tooltip, also after a deadline submission; a writing row shows "–"; the class view's snapshot contains no `grade`/`score`/`questionCount` key
- [x] 4.6 New checks: away → row red at once, back → neutral with the amber stripe; `beat_out`/`beat_hidden`/`beat_slow` = 1 → red after the next `beats`, 0 → neutral; no `animation` on the red row; a submitted row is never red
- [x] 4.7 API checks: plan per class shared by two teachers; a teacher of another class gets 404; a closed year refuses moves; default layout 20 benches; overlap and out-of-grid refused; swap, place on a taken seat from the side list, unseat; removing a bench unseats; a new roster student appears without a seat; a left student vanishes and frees the seat; photo versions only with the role
- [x] 4.8 Browser checks: drag a student onto a taken seat swaps and survives a reload; drag a bench; the popup from the bar opens, highlights on typing, closes on Esc; the live view's plan mode shows status, share, grade and the red tint; the class view shows no plan
- [x] 4.9 Run the affected exam checks, then the full `npm test` once at the end

## 5. Docs

- [x] 5.1 `docs-exam-module.md`: rewrite the live-view paragraph (clean share and its column, order by share, explanations on mouse-over, grade column, red row while a sign is current, row stripe without tooltip)
- [x] 5.2 `docs-exam-module.md`: new section on the seating plan (grid, dragging, swap, side list, photos, popup, live mode, who sees it); `docs-permissions.md`: the plan follows the class scope
- [x] 5.3 `AI/architecture.md`: live-view entry, new seating plan component, migration 027
