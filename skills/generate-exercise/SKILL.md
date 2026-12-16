---
name: generate-exercise
description: Build a SafeLearn exercise - a live-coding lesson where the teacher projects the slides and the pupils type the code along on their own laptops - consisting of the deck plus starter code plus a final-code reference. Use this whenever the user asks for an Übung, Exercise, Live-Coding, eine Mitprogrammier-Stunde, ein Praxis-Lab or a hands-on lesson, names an `Ex - *.md` file, asks for Starter-Code or ein Start-Repository für die Klasse, or says things like "die Schüler sollen mitcoden", "eine Übung zu X", "Stunde wo wir gemeinsam Y bauen". Choose this over generate-presentation whenever the pupils are meant to end the lesson with running code of their own rather than with notes.
---

# Generate a SafeLearn Exercise

> Paths: `<this skill's folder>` is the folder this `SKILL.md` lies in (installed: `~/.claude/skills/generate-exercise/`);
> `<skills folder>` is the folder above it, holding the other safeLearn skills. Used as an MCP prompt without
> installing, read a file of this skill as the resource `skill://core/generate-exercise/<path>` of the safeLearn server.

An exercise is a lesson the class types. The teacher stands at the projector and
talks, the pupils build the thing on their own machines, and everybody leaves
with a working repository that is slightly different from everybody else's -
because they typed it, made their own small choices, and hit their own typos.

That last part is the whole design constraint. A lecture deck can assume the
audience is where the slide says they are. An exercise deck cannot.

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

## 1. Load the specs and the sibling skill

- `<this skill's folder>/exercise.md` - what an exercise is and what it has to ship
- `<skills folder>/generate-presentation/presentation.md` - the markup, the mandatory slide
  flow, the icon set, the Shiki languages
- `<skills folder>/generate-presentation/SKILL.md` - the deck workflow

Read all three before writing. Everything the `generate-presentation` skill says
about markup, side-by-side, fragments, quotes, language and the final check
applies here unchanged - an exercise deck is a SafeLearn deck. This file only
covers what is different because the class is typing.

## 2. Three deliverables, not one

A deck alone is not an exercise. Ship all three:

**Starter code** - either code the pupils clone (by default a `code/` folder beside the deck), or slides that walk
them through creating the project from scratch with the tools they already know.
Both are legitimate; ask which one fits. From scratch is better when the setup
itself is worth teaching (a new framework's generator, a fresh Docker setup);
a clone is better when the setup is boilerplate that would eat the lesson.

**The deck** - the guided path from starter to result.

**Final code** - the end state, by default in a `final-code/` folder. This is what a
pupil compares against when their version does not work, and what the teacher
falls back on. By default produce it as a folder; the user turns it into the
`final-code` branch of the starter repository afterwards. Where the conventions
(Code) name a place for code, build it outside the teaching material and say what
goes where; never put a code folder where they forbid it.

Assume the class already knows Git, GitHub, Docker, DockerHub, the language, its
mainstream IDE and starter pages like `code.quarkus.io` or Spring Initializr.
Slides that re-teach those burn lesson time.

## 3. Collect the input before generating

Ask in one block, then build:

- **Target** - what exactly runs at the end of the lesson, concretely enough that
  you could demo it
- **Stack** - language, framework, versions, build tool
- **Starter shape** - clone or from scratch (see above)
- **Lesson length** - this sets the number of steps more than anything else
- **Prior lesson** - what this builds on, so step one starts where they are
- **Language** of the deck (the code is always English)

Teacher and project folder are handled as in `generate-presentation`: establish
the teacher's working folder, take places and names from the conventions, and read
what was taught before. With numbered units that is first of all the unit's own
presentations and the units before it. By default write into
`<working folder>/generate-exercise/` and read the decks in
`<working folder>/generate-presentation/` - everything there that is not a
`slide-set - *.md` outline is a deck the class has seen. Each teacher has their own stack - there is no shared pool.

## 4. Shape of an exercise deck

The standard SafeLearn flow still holds, with three adaptations that matter:

**Show the finished thing first.** Before the first line is typed, the class sees
what they are building and why it is worth an hour. A lecture earns attention by
posing a problem; an exercise earns it by showing the destination.

**Every step is explain -> type -> verify.** The verify part is not optional. A
step that ends with "run it, you should see X" lets a pupil notice within seconds
that they are off course. A step that ends with the code lets them discover it
twenty minutes later, when nobody can reconstruct what went wrong.

**End with extensions, not just a summary.** In any class, some pupils finish
early. Give them two or three concrete extensions to attempt - this is what the
spec's optional deep-dive section is for in an exercise. Otherwise the fast ones
idle and the teacher cannot spend time with the ones who need it.

Then the usual close: `Questions ?` with the standard image, then `References`.

## 5. Pacing - the part that decides whether the lesson works

The teacher waits for the class at several points. Make those points explicit
rather than hoping the teacher improvises them:

- Mark each one with `⏰` in the slide title or a bullet - a visible, greppable
  sync point ("⏰ Alle so weit?"). This is a convention of this skill, not of the
  spec, but an exercise without deliberate catch-up beats spreads the class out
  within fifteen minutes.
- Put one after the setup, after each step that touches more than a few lines,
  and before anything that builds on the previous step being correct.
- Use `##fragment` at the same granularity you would speak: one bite, a pause,
  the next bite. In an exercise the pause is also typing time.

**Budget the typing.** A code block on a slide should be typeable in about two
minutes. Anything longer belongs in the starter code, with the slide showing only
the part that changes. Pupils who spend the lesson transcribing boilerplate learn
transcription.

## 6. Writing code the class can actually follow

**Show deltas, not final files.** Each slide adds one identifiable thing. The
pupil should be able to see what is new without diffing against their own screen.

**Never anchor to line numbers or exact file state.** Say "in your resource
class", "next to the constructor", "below the existing import" - never "at line
47". Their file is not your file, and by step four it is nobody's file. This is
the direct consequence of every pupil ending up with their own version.

**Make each step independently recoverable.** If a pupil's step three is broken,
step four should still be explainable from the deck plus `final-code/`. Avoid
chains where one early typo silently poisons everything after it.

**Prefer side-by-side for code**: the fence on one side, the explanation bullets
on the other. Code is narrow and slides are wide. The explanation bullet also
does double duty - it is what the pupil reads at home when nobody is talking, so
write it as a sentence that stands on its own.

**Keep code and comments English** even in a German deck ([[htl-schreibregeln]]).

## 7. Where things land

Where the conventions speak, the deck gets their folder and name (kind: exercise)
and the code goes where their section Code says. The default, without conventions:

```
<working folder>/generate-exercise/
├── (04) Quarkus REST (EXE).md
└── (04) Quarkus REST (EXE)/
    ├── code/          -> becomes the starter repository
    └── final-code/    -> becomes its final-code branch
```

By default the deck is called `(<position>) <Title> (EXE).md`, with the position and
the title of the presentation it belongs to, e.g. `(04) Quarkus REST (EXE).md` beside
`(04) Quarkus REST (PRES).md`. Whatever the file is called, the `#` title stays the
readable `# Ex - <Title>`.

**Never invent a repository URL.** The user wires up GitHub afterwards and
replaces the link, unless the conventions name the repository and you checked that
it exists. Write an obvious placeholder such as `<STARTER-REPO-URL>` that
is impossible to mistake for a real address - a plausible-looking but wrong
`github.com/...` link handed to a class is worse than no link.

## 8. Check before handing over

```bash
python3 <this skill's folder>/scripts/check_exercise.py "<path to the deck>" \
  [--code "<starter code>"] [--final-code "<final code>"]
```

The two options name the code when it does not lie beside the deck.

It runs the full slide-structure check from `generate-presentation` (so markup
errors surface the same way), then adds the exercise-specific ones: missing
`code/` or `final-code/`, a concrete repository URL that looks unverified, code
blocks to type with no `⏰` checkpoints anywhere, and any code block on a slide
whose lines appear nowhere under `final-code/` - which means the deck and the
reference end state have drifted apart.

Deck errors must be fixed. The exercise findings are advisory: the script cannot
know your lesson, so read them and decide. A snippet that is deliberately
illustrative will be flagged, and that is fine.

## 9. Report back

Say where the deck and both code folders landed, walk the step sequence briefly
(what the class has running after each one), name where you put the checkpoints,
and state clearly what the user still has to do by hand: create the repository,
push the starter code, push the final code as its branch, and replace the placeholder link.
Flag anything you could not verify - a framework version, an API that may have
moved - rather than letting a class discover it live.
