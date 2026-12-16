# Names of Pages and Folders
SafeLearn reads three things from a file's name: its **place**, its **name** and what **kind** of material it is. With that, the navigation tree can show a presentation, its exercise and its homework as one row instead of three.

Both additions are optional. A file called `Change Log.md` is simply a page called *Change Log*.

## The Pattern
| | Pattern | Example |
| --- | --- | --- |
| Page | `(position) name (KIND).md` | `(04) State Hoisting (EXE).md` |
| Folder | `(position) name` | `(02) Docker` |

* **Position** — one to three digits in parentheses, then a space, at the very start. Positions order as numbers, so `(2)` stands before `(10)`.
* **Kind** — a space, then two to six capital letters A to Z in parentheses, at the very end of a page's name. A folder has no kind.
* **Name** — everything in between. It may hold parentheses itself.

| File name | Position | Name | Kind |
| --- | --- | --- | --- |
| `(04) State Hoisting (EXE).md` | 4 | State Hoisting | EXE |
| `(05) REST (Gruppe A) (STST).md` | 5 | REST (Gruppe A) | STST |
| `Change Log.md` | — | Change Log | — |
| `Streams (part 2).md` | — | Streams (part 2) | — |
| `JPA (04) Queries (PRES).md` | — | JPA (04) Queries | PRES |

The last one shows that digits in parentheses are a position only at the very start.

> **Careful with names that end in capitals in parentheses.** `Introduction (HTML).md` is read as a page *Introduction* of the kind `HTML`. If that is not what you mean, write it differently: `Introduction to HTML.md`.

## Kinds
Any two to six capitals are a kind; there is no list you have to register one in. These are the ones the [skills](docs-mcp.md#skills) use:

| Kind | Material | Colour in the tree |
| --- | --- | --- |
| `PRES` | presentation | light green |
| `TECH` | technical reference | dark green |
| `EXE` | exercise | yellow |
| `ROUT` | learning route | yellow |
| `HW` | homework | red |
| `HAND` | handout | red |
| `STST` | short test | red |
| `MTST` | test | red |
| `PROJ` | project | red |

Yellow is what a student works through on their own screen; every kind not listed is red.

They are ordered `PRES`, `TECH`, `EXE`, then every other kind by alphabet.

## Units
The pages of one folder with **the same position and the same name**, letter for letter, are one unit:

```
(02) Docker/
├── (01) Containers (PRES).md   ┐
├── (01) Containers (EXE).md    ├ one row: 01 Containers   PRES EXE HW
├── (01) Containers (HW).md     ┘
└── (02) Compose (PRES).md        another row
```

* The first page in the order of kinds is the unit's **main page**: the name in the tree leads to it.
* A page without a kind counts as `PRES` when the others of its unit have kinds and none of them is `PRES`.
* If a file does not join the row you expect, compare the names letter for letter.

## What the Navigation Tree Shows
* **A row per unit**: the position, the name, and at the right a link per kind. Only kinds you may read are shown. The name opens the main page, so pointing at it also marks that page's kind, and the other way round.
* **The tree opens at the page you are on**, however far down it stands.
* **Folders** show their name — without the position, which only orders them — and how many pages you may read in them, subfolders included.
* **The order**: subfolders before pages; entries with a position first, by number; the rest by name, as ever.
* **A long name** continues on the next line instead of being cut off.
* **The folder you are in** stays named at the top of the tree while you scroll through a long one. Click it to get back to the folder's beginning.

## Links and Equal File Names
Positions make equal names likely: two topics may both start with `(01) Basics (PRES).md`. A wiki link names a page by its file name, so `[[(01) Basics (PRES)]]` then means neither, and SafeLearn shows it as plain text. Write the path from the corpus's top folder, as Obsidian writes it with *New link format: Absolute path in vault*:

```
[[WMC/JPA/(01) Basics (PRES)]]
[[WMC/JPA/(01) Basics (PRES)|the basics of JPA]]
```

On an instance with a login, a teacher finds every link that is ambiguous or dead on the page [References](docs-installation.md#administration-pages) in the settings menu.
