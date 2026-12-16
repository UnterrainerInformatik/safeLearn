---
name: generate-presentation
description: Build a SafeLearn presentation (Markdown + Obsidian + Reveal.js) from a topic or a slide-set outline - the deck that works both as a projected lesson and as a self-study document for the pupils. Use this whenever the user asks for a Präsentation, Vortrag, Folien, ein Slide-Set, eine Stunde or a deck about some topic, names a `slide-set - *.md` file, drops an outline into their `<working folder>/generate-presentation/` folder, or says things like "mach mir eine Präsentation über X", "Folien für morgen", "ich brauch was für die Stunde über Y". Also use it when an existing SafeLearn deck has to be extended, restructured or checked for broken side-by-side/fragment markup.
---

# Generate a SafeLearn Presentation

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-presentation/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-presentation/<path>` of the safeLearn server.

A SafeLearn deck is one Markdown file that has to survive two very different
readings: the teacher projects it and walks the class through it, and the same
pupils open it later at home as a document. Reveal.js markup (`##fragment`,
`##side-by-side-*`) disappears in document mode, which is why the file can carry
presentation pacing without becoming unreadable prose.

That dual purpose drives every decision below. A slide that only makes sense
when somebody is talking over it fails half its job.

If the pupils are meant to type code along and leave with a running repository of
their own, this is not the right skill - use `generate-exercise`, which adds the
starter code, the final-code reference and the pacing that live coding needs.

## Where files go

The instance decides where teaching material lies and what it is called, not this skill. Before you look for or
write any file, call the safeLearn server's tool `get_conventions` and read the answer fully.

- **Where the conventions speak, they win** over every folder and file name in this skill and its other files - for
  what you read (earlier decks, the matching exercise, the material of a test) as well as for what you write. They
  speak under the headings Material, Class issues, Code, Question pool and Working files; for a part they leave out,
  the default here applies.
- **No conventions** (`null`), or no safeLearn server connected: use the defaults. Every folder like
  `<working folder>/<skill name>/` and every file name pattern in this skill is such a **default**, also in examples.
- **Teaching units**: where the conventions number units, a unit's material is every file with its topic and number -
  read all of it. A new file of an existing unit takes that unit's number; for a new unit propose the next free
  number and ask.
- **Names and links**: the default name of a page is `(<position>) <Title> (<KIND>).md`. Before you write a page, follow
  `<skills folder>/generate-presentation/names-and-links.md` (or the resource of that name): it states the kinds, and what
  to do with the existing links when the file name is already taken in another folder.
- **Before you write, show the teacher the full target path.** Never write outside the teacher's working folder.

## 1. Load the spec - it is the source of truth, not this file

Read `<this skill's folder>/presentation.md` completely before writing anything. It holds
the authoritative markup rules, the mandatory slide flow, the icon set and the
Shiki language list, and the user edits it. This skill adds the workflow and the
traps around it; where the two ever disagree, the spec wins.

If that file is missing (working outside the vault), say so and ask for the spec
rather than guessing the markup.

## 2. Find the teacher, the project folder, and what was taught before

The teacher's **working folder** is where their material lives on their own computer - for an
instance such as secureLectures the local copy of its Nextcloud share, otherwise wherever they keep
their lessons. Ask for it once if the conversation does not make it clear, and keep using it. Inside it
every skill has by default one project folder, `<working folder>/<skill name>/`; create it when you need it.
Never write outside the working folder.
Where the conventions name no place, decks go to `<working folder>/generate-presentation/`.

In that default folder everything lies flat, input and output together. Tell them
apart by their names:

| Looks like            | Is                                                  |
| --------------------- | --------------------------------------------------- |
| `slide-set - *.md`    | an outline the teacher wrote - input for a new deck |
| anything else `.md`   | a deck this teacher has already given               |
| a folder              | code belonging to the deck of the same name         |

So read the earlier decks - with conventions those of the same topic and the units
before this one, by default those in `<working folder>/generate-presentation/` - at
least the titles and the slide headings. Each teacher keeps their own stack; **there is no shared
pool across teachers**, so do not go looking for one. That decides what counts as
already taught, not who may link to what: every finished deck lands on the shared
platform, so a wikilink into another teacher's deck is normal and needs no
caveat. Two things come out of it:
what you may treat as known (don't re-teach it, reference it with a wikilink
instead) and where the new deck has to draw a line against an older one.

A deck you generated but that has not been given yet also sits there and will
read as known next time. If a title looks like it might be unheld, ask rather
than assume.

If there are no decks at all, tell the user and ask whether there is earlier
material you should be separating this deck from - they usually know of a lecture
that is not in the repo.

## 3. Complete the input before generating

The first request is almost always underspecified, and a deck built on guesses
costs more to repair than to ask about. Collect, in one short block of questions:

- **Topic and boundaries** - what has to be in it, what explicitly not
- **Length** - roughly how much lesson time, so the slide count has a target
- **Prior knowledge** of the class, and which earlier lecture to build on
- **Language** - see section 7; mirror the outline unless told otherwise
- **Code** - is starter code needed, and in which language/framework

If an outline exists (a `slide-set - <Topic>.md` file, a pasted structure, a
description in prose), treat it as the skeleton and fill the gaps around it
rather than inventing a parallel structure. The outline's bullet order is the
teacher's intended order.

Then research the topic properly before writing - concrete dates, names, the
actual origin story, real-world users. The history beat in section 4 only works
with facts; invented history is worse than no history.

## 4. Build the arc before writing slides

The mandatory flow is in the spec. What makes a deck teach rather than list is
the storytelling underneath it, and it is always the same four beats:

1. **Problem** - what hurt, what did people do before
2. **Historical motivation** - someone, somewhere, concretely invented this, and why
3. **Mechanism** - how the thing actually works
4. **Current usage** - where it lives today, what the pupils already touch

Sketch that arc first: which main slide (`##`) carries which beat, and which
sub-slides (`###`) hang under it. Only then write markdown. Decks that go wrong
almost always went wrong here, by starting with a definition instead of a problem.

Two patterns from the corpus that carry a lot of weight:

- **Open by collecting, not by defining.** A short survey sub-slide ("Where have
  you already seen this?", "Which of your own devices do this?") activates what
  the class already knows and gives the teacher something to react to.
- **End every section with an action bullet** using `👉` - something the pupil
  writes down, tries or answers. It converts a passive slide into a beat.

A finished deck of the same topic is the reference for tone, density and pacing.
Read one when unsure how much text belongs on a slide; `search_corpus` and
`read_file` of the safeLearn server find those of other teachers too.

## 5. Write the deck

By default the file is called `(<position>) <Title> (PRES).md` and opens with its
title alone: `(03) Android - Jetpack Navigation 3 (PRES).md` starts with
`# Android - Jetpack Navigation 3`. Where the conventions name files by another
pattern, the file follows that one and the title stays the readable name of the lesson. The vault resolves wikilinks by **file
name**, so a link carries the file name, never the title.

While writing, keep these in mind - they are where decks break:

**Side-by-side is the one thing that can break the render.** A
`##side-by-side-start` must reach its `##side-by-side-end` on the same slide,
with at least one `##separator` in between, every directive alone on its own
line, never nested. Any `#`, `##` or `###` heading is a page break, so a heading
between start and end tears the block apart. Use it whenever content would
otherwise run long vertically, and always for code, which is narrow.

**Fragments direct attention, so place them where you would pause.** One stop per
manageable bite: the class reads it, the teacher may expand on it, then it
advances. Between a title and its teaser, and after every `##separator`, there is
always one. Inside a bullet list they sit at the end of each line
(`> - a point ##fragment`); everywhere else on their own line.

**A quote block must be followed by an empty line**, or the next paragraph gets
pulled into the box. Quotes are for emphasis, maximum seven lines. Plain bullets
placed between quoted bullet groups give you optical separation between steps.

**Only `####` inside a slide.** Deeper headings are unstyled, and `#`/`##`/`###`
would start a new slide.

**No `---` rules, no trailing-backslash line breaks, no `—`** - use `-`.

**After an image, a blank line, `##fragment`, then a bullet saying what to look
at.** An unexplained image is decoration; in document mode nobody is there to
narrate it.

Close with `Questions ?` carrying `![[Pasted image 20240424074417.png]]` (it
exists in the vault's assets), then `References` with raw links - the ones you
actually used plus a few for pupils who want to go further - then any optional
deep dive.

If the deck needs code, put it where the conventions (Code) say, by default in its
own folder inside the project folder, and keep code and code comments in English even in a German deck.

## 6. Check the structure before handing it over

```bash
python3 <this skill's folder>/scripts/check_slides.py "<path to the deck>"
```

It validates exactly the invariants above - unbalanced or separator-less
side-by-side blocks, quotes without a following blank line, headings at a level
that does not render, em dashes, backslash breaks, `---` rules, unknown Shiki
languages, missing fragments after separators, images without an explanation, the
Questions and References slides.

Errors mean the deck renders wrong and must be fixed. Warnings are pacing and
completeness nudges - read them and decide; good decks pass with
zero of both, so a clean run is achievable, not aspirational.

## 7. Language

Mirror the source: a German outline produces a German deck, an English one an
English deck. Both exist in the corpus and that is fine. When it is genuinely
unclear, ask - it is a one-word question and rewriting a whole deck is not.

Independent of that: code, identifiers and code comments are always English, and
cross-references to other vault notes are Obsidian wikilinks `[[Note name]]`.
See [[htl-schreibregeln]].

## 8. Report back

Tell the user where the file landed, how the arc is laid out (which `##` slides
carry which beat), what you assumed where the input was thin, which previous
lectures you leaned on or deliberately separated against, and the checker result.
If you left something out because you could not verify it - a date, an attribution
- say so rather than letting an invented fact ride into a classroom.
