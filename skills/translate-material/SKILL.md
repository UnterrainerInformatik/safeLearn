---
name: translate-material
description: Translate HTL/SafeLearn teaching documents (assignments, presentations, exercises) from German to English, including German comments and identifiers inside code blocks, while leaving Obsidian wikilinks, image embeds, SafeLearn/Reveal.js markup, and links completely untouched. Use whenever the user says "Übersetze", "translate this", or names a German source file/folder to turn into an English version.
---

# Translate Teaching Material (DE -> EN)

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/translate-material/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/translate-material/<path>` of the safeLearn server.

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

## When to use
- The user says "Übersetze", "translate", or asks for an English version of a German lecture/assignment/presentation note in this vault.
- Applies to anything in this repo (homework assignments, SafeLearn presentations/exercises, DA material) and any other markdown note in this Obsidian vault.

## 1. Figure out what to translate
- If the user names a file or path, use that.
- Otherwise look in the teacher's working folder (where their material lives on their own computer; ask for it once if it is not clear): without conventions (Working files) translation is a two-slot staging area at `<working folder>/translate-material/`, the source dropped or overwritten there as `input-document.md`. Never write outside the working folder.
- If it's unclear which file(s) are meant (none named, or several candidates), list the candidates and ask the user which to translate — there can be more than one.

## 2. Read the whole source file before translating
Read it completely, including any large diagram or code block — you must reproduce those byte-for-byte in the output, so you need to have seen them in full.

## 3. Translate the German prose and code, leave structural markup untouched
Translate freely: headings, paragraphs, bullet text, grading-criteria text, presenter notes, teacher remarks. Leave text that is already in English as-is (don't rephrase it).

**Fenced code blocks that are real source code** (` ```java `, ` ```sql `, ` ```js `, ` ```json `, etc.) also get reviewed and translated, not skipped:
- Translate German comments to English.
- Translate German identifiers - variable, method/function, class, interface, field, package names - to their natural English equivalent (e.g. `berechneGesamtpreis` -> `calculateTotalPrice`, `Ausleihvorgang` -> `Takeout`). Rename every occurrence of a renamed identifier consistently within the block/file so the code stays internally consistent.
- Leave untouched: language keywords/syntax, names defined by external libraries/frameworks/APIs (imports, annotations, standard-library method names like `println`, `toString`), and data that happens to be a string literal (e.g. test fixture values, URLs, config keys) unless it's clearly UI-facing prose meant for a reader.
- Never change program behavior or logic while translating - a rename must stay a pure rename.
- Exception carried over from before: when a fenced block is clearly a teaching annotation rather than real code (e.g. a JSON snippet with a `-> speichern als Epoch` side-note, or an obviously placeholder string like `"dein_bucket"`), translate that human-readable annotation/placeholder too.

Never modify, translate, or reformat:
- **Obsidian wikilinks** `[[Target]]` / `[[Target|Alias]]` - copy verbatim, including the target name, even if it looks translatable. These point to real vault files.
- **Obsidian image/file embeds** `![[Pasted image ....png]]`, including size suffixes like `|200`. Never touch these - images are already fine as they are.
- **Markdown links** `[label](url)` - the URL never changes. The visible label text may be translated if it's a plain description (e.g. "Abgabe unter" -> "Submission via"), but leave proper nouns/product names alone.
- **Diagrams** (` ```plantuml `, mermaid, etc.) - these you *may* and generally *should* translate: German entity/object/interface/field names and labels (e.g. PlantUML names like `Rechnung`, `Ausleihvorgang`) become their English equivalents (`Invoice`, `Takeout`, ...). Only the human-readable labels change - leave the diagram syntax, keywords (`entity`, `object`, `interface`, `frame`, `database`, `<<UNIQUE>>`, `<<FK>>`, ...), arrows/notation, and structure untouched.
- **SafeLearn/Reveal.js markup directives**: lines like `@@@ teacher`, `@@@ #variant-private`, `@@@ #variant-public`, `@@@ #optional`, `@@@`, `##fragment`, `##side-by-side-start`, `##side-by-side-end`, `##separator`. Copy verbatim - these are structural control tags, not prose. One exception: a retired marker in the source (`#exam`, `#practice`, `#answer`, renamed on 2026-11-22) hides its block from everyone in safeLearn - write the new name (`#variant-private`, `#variant-public`, `#optional`) and say so in the report.
- **Handout variables** `%%var NAME%%` (e.g. `%%var CLASS%%`, `%%var FRANKLYN_PIN%%`): copy verbatim, the name is a key the exam module fills.
- **Plain URLs** (reference lists, classroom links, dashboards) - never change.
- **Mixed-language titles that are already English-flavored** (e.g. "HW - Quarkus First Backend 2 (REST)") - leave the title as-is unless an actual German word appears inside it, in which case translate just that word.
- The exact structure of the source: blank lines, indentation style (tabs vs. spaces), trailing double-spaces (markdown hard line breaks), bullet markers, numbering. Don't "clean up" the original's formatting quirks.
- Never introduce a `—` (em dash) in the output; use `-` instead ([[htl-schreibregeln]] applies to English output too).

## 4. Where to write the result
- If the source is `input-document.md` inside a `<working folder>/translate-material/` folder, write the translation to `output-document.md` in that same folder (overwrite it - that folder is a two-slot staging area the user copies back into the Obsidian vault by hand).
- For any other source file, write the translation next to it. The translation keeps folder, position and kind and carries the translated title (e.g. `(06) Sammlungen (PRES).md` -> `(06) Collections (PRES).md`); if that name is taken in the folder or the title does not change, append " (EN)" to the title, in front of the kind (`(06) Streams (EN) (PRES).md`). Confirm the name with the user if it isn't obvious.
- If multiple files were translated in one go, write each to its own matching destination.

## 5. When done
Briefly tell the user what was translated, note any German diagram labels and any German code comments/identifiers you translated (list renamed identifiers if there were more than a couple), and explicitly call out anything left untouched on purpose (wikilinks, images, markup directives, external library names) so they can double-check before copying it back into Obsidian.
