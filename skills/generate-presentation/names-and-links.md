# Names and links of teaching material

Shared by every safeLearn skill that writes a page. The instance's conventions (`get_conventions`) win over the
names here; the step on links holds always.

## The default name

`(<position>) <Title> (<KIND>).md`, for example `(04) State Hoisting (EXE).md`.

- **Position** - optional: 1 to 3 digits in parentheses and a space at the very start. The place of the unit inside its
  folder. Take the number of the unit the material belongs to; leave it out when there is no order.
- **Title** - the readable name of the lesson. It may hold parentheses, such as `(Gruppe A)`.
- **Kind** - a space and 2 to 6 capital letters A-Z in parentheses, at the very end:

| Kind   | Material                          |
| ------ | --------------------------------- |
| `PRES` | presentation                      |
| `TECH` | technical reference               |
| `EXE`  | exercise                          |
| `HW`   | homework                          |
| `HAND` | handout                           |
| `STST` | short test                        |
| `MTST` | test                              |
| `PROJ` | project                           |

A folder is called `(<position>) <Name>`; a folder has no kind. safeLearn's navigation tree shows the pages of one
folder with the same position and the same title as one row with their kinds as links, so the deck and the exercise of a
unit carry **exactly** the same position and title. The `#` title inside the file is the title without position and kind,
unless the skill says otherwise.

Files with older names stay as they are. Rename one only when the teacher asks for it.

## Before you write a page: is the file name taken?

A wiki link names a page by its file name. Once two folders hold the same file name, a link without a path means neither
of them, and safeLearn shows it as plain text. So before you write `<name>.md`:

1. Look for a page with exactly this file name in any folder: `list_files` of the safeLearn server, or a search through
   the teacher's working folder when no server is connected. The file you are about to overwrite does not count.
2. **None: write the file and change no other.**
3. **One exists: tell the teacher**, with its full path. Then, in the teacher's working folder, rewrite every link and
   embed that names it without its path to the full path from the corpus root, without `.md`:
   - `[[(01) Basics (PRES)]]` becomes `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)]]`
   - `[[(01) Basics (PRES)|JPA basics]]` becomes `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)|JPA basics]]`
   - `[[(01) Basics (PRES)#Queries]]`, `[[(01) Basics (PRES)#^id]]` and `![[(01) Basics (PRES)]]` keep their heading, block
     and `!` the same way.

   Leave links inside code as they are. Only then write the new file.
4. Write your own links to either page with the full path too.
5. Several already exist: their links should carry paths by now. `check_references` lists the ones that do not; show
   them to the teacher and ask which page each one means. Never guess.

Once the instance has picked the files up, call `check_references` (read-only): it lists every link that is still
ambiguous or dead, and the handout paths of tests, projects and homework that no longer name a page.
