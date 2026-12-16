## Context

Motivation: proposal.md. What shapes the approach:

- `exam/client/frame.js` holds `button`, `linkButton`, `confirmButton` and `saveOnChange`; all 30 or so confirmations go through `confirmButton`. Dialogs are native `<dialog>` elements, each built by hand.
- `css/exam.css` (4,430 lines) already has variables for row tones, but about 130 literal colours besides. Dark mode is the class `dark-mode` on `#markdown-content`, and dialogs are appended inside it.
- `removeFromRoster` only sets `left_at`, but also recomputes the make-ups ahead, which can drop a retake. `removeBench` deletes seats in the class's plan and in every sitting's own arrangement. Changing a test's questions replaces the copy and sweeps orphaned images. None of them can be reversed by calling the opposite route.
- A course, a class and a school year can be deleted only while they hold no results; the server refuses otherwise.

Sketches 4 and 5 in `AI/ui-review/sketches.html` show layout and density; their colours and distances are not binding.

## Goals / Non-Goals

**Goals:**
- Later proposals can build pages from the shared parts without new CSS for fields, dialogs or feedback.
- No destructive action can be triggered by a double click or a held key.

**Non-Goals:**
- Rearranging pages: navigation, gradebook columns, live view and pool are proposals 3 to 6.
- The student's attempt page, including its two-click Submit (own code in `attempt.js`).
- The instance's own pages outside the module.
- Moving stored help state or undo between devices.

## Decisions

**D1 - Design values as variables at the root.** `--sl-exam-space-*`, `-radius-*`, `-surface*`, `-border*`, `-text*`, `-accent`, `-danger` and two sizes for secondary text (0.9em, 0.8em) are set on `:root` and overridden under `.dark-mode`, so dialogs and popovers see them too. Literal colours in `css/exam.css` move to them; the sheet's existing tone variables stay. A static test allows literal colours only in variable definitions. Alternative: variables on `.sl-exam` - rejected, some parts (the bar, the date picker's popup) stand outside it.

**D2 - Fields are styled by element under `.sl-exam`, not by a class per field.** Selectors cover `input` (by type), `select`, `textarea` and the date input. This reaches every existing field without touching the call sites, and a new field cannot forget its class. Exceptions (slider, rich text, the sheet's dense cells) adjust height and border through variables. Alternative: a `field()` builder only - rejected as the sole means, existing fields would stay unstyled.

**D3 - `formField({ label, hint, field })` and `openDialog({ title, body, actions })`.** The first draws label, field, hint and message and wires `for` and `aria-describedby`. The second draws title, body and actions at the lower right, handles Escape and returning the focus, and replaces the hand-built dialogs; the scrolling behaviour of the bar's creation dialogs stays as a variant. "Required" is judged on `blur` and on submit, via a `was-left` class.

**D4 - A refusal's reason.** `saveOnChange` creates one message element per refused field, tied by `aria-describedby`. In a form it stands under the field. In a table it would change row heights and be clipped by the scroll container, so there it is a small popover in the top layer, shown when the value is refused and whenever the field has the focus or the pointer. `title` is no longer used for it.

**D5 - One save status per page.** `frame.js` already keeps the set of fields being saved; it gains the set of refused ones. `saveStatus()` draws the state of both sets and is placed where the sentence stood. With refused fields it is a button that moves the focus to the first. It is a polite live region that announces only changes to "not saved" and back, not every save, which would talk over typing. An element that is redrawn or removed leaves the sets.

**D6 - Help is a disclosure.** `helpSection({ id, title, content })` draws a "?" button with `aria-expanded` beside the title and the text below it, closed at first. State is kept in `localStorage` under the username and the help's id, like the module's other view choices. Alternative: stored on the server - rejected, a route and a table for a fold state are out of proportion; the cost is that the state does not follow to another device.

**D7 - Icons.** `exam/client/icons.js` holds the few Lucide shapes the module uses and builds them as SVG nodes; `lucide-static` stays a server dependency. A unit test compares the shapes with the installed package. Alternative: serving the whole package to the client - rejected, it is far larger than the dozen icons needed. Arrows and ✓/✗ in text stay characters where they are content and not a control.

**D8 - Tier by damage, decided at the call site.** Three functions in `frame.js`, so the choice is visible where the action stands:

| Tier | Function | Actions |
|---|---|---|
| a, can be taken back | `undoableButton` | student off the roster; teacher off a class; question out of an unwritten test (online and on paper); bench off the class's plan |
| b, final, no student data | `confirmButton` | scheduled sitting; unwritten test; column or project without results and notes; empty category; question; import taken back; seating plan; submission login link |
| b, overwrites or withdraws, nothing deleted for good | `confirmButton` | distribute groups; suggest groups; back to the class's plan; end project; take back a release |
| c, final, with student data | `dangerButton` | discard a test; delete a written test; end a sitting; reschedule over attempts; delete an attempt; question out of a written test; column or project with results or notes; course; class; school year; close a school year; retention removal; photos |

Course and school year are empty when they can be deleted. They are in tier c all the same, as the backlog asks: they are rare, and the dialog says that they hold no results.

**D9 - The second click counts after 400 ms without a click.** Each click that comes earlier starts the wait anew. A triple click and a held Enter key, which repeats far faster, therefore never confirm. The five-second fallback, Escape and clicking elsewhere stay.

**D10 - The danger dialog.** It names the object in the title, lists the losses with their numbers and repeats the main one on the red button ("Delete 20 results"). The focus starts on Cancel, so Enter does not destroy. While the request runs both buttons are disabled; a refusal is shown inside the dialog. Numbers come from the data the page holds. Where the server already compares the confirmed number, it keeps doing so, and a refusal for a changed number updates the dialog.

**D11 - Undo is held on the server, in memory.** A removal of tier a records what it removed, under a random token bound to the user, for 60 seconds; `POST /exam/api/undo/:token` puts it back once. The token travels in the response header `Exam-Undo`, so answer bodies, tests and MCP tools stay unchanged. Recorded are:
  - roster: the entry, and the participants of the make-ups ahead as they were;
  - bench: the bench with its id, and its seats in the plan and in sittings' arrangements;
  - question: the copy's rows with answers, weights, lines and group, its usage records, and swept images;
  - teacher: the entry.

The restore runs in one transaction and checks first: the year is open, the test is unwritten and unchanged since, the bench's cells and the seats are free, the user may still make the change. A student who has been seated elsewhere meanwhile keeps the new seat. Otherwise it is refused with a reason and changes nothing. Alternatives: delaying the request in the browser - rejected, closing the page would lose the removal, and others would still see the old state; sending the removed data back from the client - rejected, the server would have to trust it; a table - rejected, nothing needs to outlive a restart for eight seconds.

**D12 - The undo notice.** It stands at the page's lower edge outside the element, so a redraw does not remove it. It shows for eight seconds, waits while it has the pointer or the focus, and is a polite live region. Several stand above each other. The server's 60 seconds cover the waiting.

## Risks / Trade-offs

- [Styling by element changes fields nobody looked at] → the browser check walks the module's pages in light and dark; the screenshots of `AI/ui-review/shots` are compared before and after.
- [Higher fields make the gradebook sheet taller] → the sheet's cells keep their density through the variables, with 24 px as the lower bound; `probe.mjs` is run before and after.
- [Moving about 130 colours shifts a shade] → values are mapped one to one first and merged only where nearly equal.
- [Undo is lost when the instance restarts] → the notice then says that it can no longer be undone; the student or bench can be added by hand.
- [Browser checks click twice quickly] → a shared test helper confirms per tier and waits out the 400 ms.

## Migration Plan

No database migration. Deploying replaces client and server together; rolling back is the previous image.
