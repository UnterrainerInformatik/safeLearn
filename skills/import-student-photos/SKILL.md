---
name: import-student-photos
description: Import the official student photos from WebUntis into a safeLearn instance, end to end, for a teacher who holds the student-images role (the own classes; an admin every class). Use this whenever the user wants to import, refresh or update Schülerfotos, student photos or WebUntis-Fotos in safeLearn, asks to "die Fotos der 4AHIF holen", or names /exam/photos together with WebUntis. The photos never pass through the conversation - the export file goes straight from disk to the instance.
---

# Import student photos from WebUntis

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/import-student-photos/`).
> Used as an MCP prompt without installing, read a file of this skill as the resource
> `skill://core/import-student-photos/<path>` of the safeLearn server.

The photos are of real students. Three rules hold for the whole run:

- **Never read the export file, and never pass it or an image to a tool.** It goes from disk to the
  instance with one `curl` call. The tools answer with counts and usernames only.
- **Nothing is stored before the teacher agrees.** Show the counts, ask, then confirm.
- **Delete the export file at the end**, whatever happened.

## 1. Check that this can work

1. The safeLearn MCP server of the instance must be connected and offer `begin_photo_import`,
   `get_photo_import`, `confirm_photo_import` and `discard_photo_import`. If it does not, stop: the
   instance is too old, or its exam module is off.
2. Only a teacher holding the client role `student-images` may import. A `403` from
   `begin_photo_import` means the teacher lacks the role - tell them so and stop. Do not retry.
   A teacher who is no admin imports for their own classes only: the students on the roster of a
   class they are entered in. An admin holding the role imports for every class.
3. Ask which classes to import, for example `4AHIF, 4BHIF`.

## 2. Export the photos in WebUntis

The export runs in the teacher's own signed-in WebUntis tab. It uses that session only and sends
nothing anywhere but to WebUntis; the result is a file the browser saves.

1. If a browser tool is available (Claude in Chrome or the built-in browser), use the teacher's tab
   with WebUntis open; otherwise guide the teacher through these steps.
2. Run the whole content of `<this skill's folder>/webuntis-photos.js` in that tab (developer console,
   or the browser tool's script runner). A panel "safeLearn photo export" appears at the top right.
3. For each class: open the class register of a lesson of **that class alone** (a lesson shared by
   several classes mixes their students), check the class the panel shows, press "Add this
   register". The panel lists the class with the students found and those without a photo.
4. Press "Download export". The browser saves `webuntis-photos-<date>.json`, usually into the
   downloads folder. Find its path - by its name, not by opening it.

The details of the pages the script relies on are in `tools/webuntis-photos.md` of the safeLearn
repository. If WebUntis has changed and the script finds no students, say so and stop.

## 3. Upload the file

1. Call `begin_photo_import`. It returns `importId` and a one-time `uploadUrl`, valid 15 minutes.
2. Send the file there, straight from disk:

   ```bash
   curl -sS -X POST -H 'Content-Type: application/json' --data-binary @"<export file>" "<uploadUrl>"
   ```

   The answer is the same report `get_photo_import` gives. A `404` means the URL was used or has
   expired, or the instance restarted: call `begin_photo_import` again. A `413` means the file is too
   large: export fewer classes at a time.

## 4. Show the counts and ask

Call `get_photo_import` and show the teacher, per class: matched, ambiguous, unmatched, failed
(not a usable image) and how many matched ones replace a photo already stored.

For each ambiguous photo the report gives a `key`, its class and the candidates' usernames. Ask the
teacher which username is right, or whether to skip it. Do not guess.

Unmatched photos are never stored - usually a student not (yet) in the directory or a name spelt
differently. For a teacher who is no admin, every photo of a class they are not entered in, or of
a student not yet on their class's roster, is unmatched too: say so when a whole class comes back
unmatched, and that an admin can import it. Mention them; nothing more is needed.

## 5. Confirm or discard

- The teacher agrees: call `confirm_photo_import` with `importId` and `choices` (`[{ key, username }]`
  for the ambiguous ones decided). Report how many were stored and skipped.
- The teacher declines: call `discard_photo_import`.
- A `403` from `confirm_photo_import` means the teacher was taken out of a class since the upload;
  nothing was stored. Do not retry: start a new import.

An import not confirmed within 15 minutes of the upload is dropped by the instance.

## 6. Clean up

Delete the export file from disk and tell the teacher you did. It holds photos of real students and
is not needed any more.
