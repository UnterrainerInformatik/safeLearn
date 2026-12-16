---
name: maintain-material
description: Keep the teaching material of a safeLearn instance consistent - repair dead and ambiguous wiki links and stored handout paths, rename or move a page together with every link to it, and take over finished material (a colleague's exercise, an older deck) into the corpus. Use whenever the user says "repariere die Links", "tote Links", "Verweise prüfen", "benenne die Datei um", "verschiebe", "übernimm diese Übung", "leg das in den Korpus", or the References page lists something.
---

# Maintain Material

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/maintain-material/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/maintain-material/<path>` of the safeLearn server.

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

## Rules for every job below

- The server never writes the corpus. You change files in the **teacher's working folder**, the local copy of the
  corpus; the instance picks them up once they are synced.
- **Show a table old -> new first** and wait for the teacher's yes. When the teacher has already told you to go ahead,
  go ahead with what is certain and list what you had to choose afterwards.
- **Back up** every file you will change to a folder outside the corpus, and tell the teacher where it is.
- Change the link's target only. Display text (`|...`), heading (`#...`), block (`#^...`), the `!` of an embed and the
  file's line endings stay. A link written as code stays as it is.
- Check the number of replacements in each file against the number of entries, and stop when they differ.
- Where the working folder is synced by Obsidian, Nextcloud or the like, ask that nobody edits the files meanwhile.

## 1. Repair references

1. Call `check_references`. Note `scannedAt`: what was changed after it is not in the answer yet.
2. Work out each target:
   - `ambiguous`: one of the `candidates`. The sentence and the folder the link stands in usually say which. Write the
     full path from the corpus root, without `.md`.
   - `dead`: `suggestions` are guesses from words. Take one only when the sentence around the link fits it; open both
     pages when two fit. An exercise and its deck often share a title: a link that speaks of an exercise means the
     `EXE` page. Nothing fits: look with `search_corpus` and `list_files`, and ask the teacher for a list of old and new
     names if files were renamed. Still nothing: leave the link and report it. Never invent a target.
   - The material a link names may never have been in the corpus. Then say so; a link to the nearest page is the
     teacher's choice, because the sentence will no longer be quite true.
3. Write the links, as the rules above say.
4. `handouts`: for an entry with `candidates`, call `correct_handout_path` after the teacher agreed. Without
   candidates the file was renamed: find it, then set it with `update_test`, `set_project_handouts` or `update_column`.
5. Once the files are synced, call `check_references` again until `scannedAt` is newer than your change. Report what is
   left and why.

## 2. Rename or move a page

1. Ask `check_references` first, so old damage is not mistaken for new.
2. **Is the page a stored handout?** Tests, projects and homework keep the path. The conventions may forbid the move;
   otherwise tell the teacher that the stored path has to be corrected afterwards.
3. Is the new file name taken in another folder? Follow
   `<skills folder>/generate-presentation/names-and-links.md`.
4. Find every link and embed that names the page, with and without its path, with display text, heading or block.
   Rename the file, then rewrite them. A move alone breaks only the links that carry the path.
5. Finish with steps 4 and 5 of "Repair references".

## 3. Take over finished material

For a page that exists already, in a colleague's folder or an old archive.

1. Read it completely. **Never change the original**, and never write into another teacher's folder.
2. Work out the target by the conventions: unit, number, kind. The exercise carries exactly the topic, number and title
   of the unit's presentation. Show the full path; never overwrite a page without asking.
3. Compare with the material already there. Is there a newer version of the same lesson, or a handout built from
   another one? Say so.
4. Adapt the copy only where it has to fit: wiki links to the names used here, images present in the corpus, and
   placeholders such as `<STARTER-REPO-URL>`. Everything else stays word for word.
5. **Check the code it links to, do not assume it.** Look into the repository: does the starter code lie on the branch
   and in the folder the page names, is the final code the one this page describes, do the first commands of the page
   run? Keep the placeholder where nothing is published.
6. Publishing code, or replacing what is published, is a step of its own: say what is missing and ask.
7. Point links at the new page that had to point elsewhere without it, and finish with step 5 of "Repair references".

## When done

Say what changed and where the backup lies, list each target you chose rather than knew, and name what is still open.
