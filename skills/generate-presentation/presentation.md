# SafeLearn Presentation Specification for AI
## Purpose of SafeLearn
SafeLearn is a teaching platform designed to unify all teaching materials using Markdown and Obsidian, while allowing rendering as:
- Interactive presentations (Reveal.js)
- Readable documents (for students on any device)

Key idea:
> One single Markdown file serves both as presentation AND learning document.

---
## File Structure for Output
- **The instance's conventions win.** Where the safeLearn server's tool `get_conventions` states places and names for material, use those. The project folder, its flat layout and the names below are the defaults for an instance without conventions.
- Every teacher works in their own working folder (where their material lives on their own computer). Inside it, every skill has by default one project folder. The project folder for a presentation is `<working folder>/generate-presentation/`.
- Ask for the working folder if it isn't clear, and never write outside it.
- The working folder separates **writing**, not ownership of the content. Finished decks are uploaded to the shared SafeLearn platform, and there they belong to everybody. A wikilink from one teacher's deck into another teacher's deck is therefore normal and wanted: set it without a warning and without asking whether the teacher would rather have their own version. Only the files on disk are per teacher.
- The default project folder is flat: `slide-set - *.md` files are outlines the teacher wrote as input, every other markdown file is a deck this teacher has already given, and folders hold the code belonging to the deck of the same name.
- Look at those decks (with conventions: at the decks of the same topic) for lectures that already exist in this teacher's corpus. Every teacher keeps their own stack - there is no shared pool to scan. That is a statement about what counts as **already taught for this class**, not about who may link to what. If you don't find any, ask the user if there are any previous lectures that would help to separate the new presentation against.
- The new markdown-files you'll generate go where the conventions say, by default into the project folder
- When you generate code, put it where the conventions say; by default create a new folder in the project folder that will contain that code
---
## Core Goals
- Single source of truth for teaching materials
- Dual usage:
  - Presentation (teacher-led)
  - Self-study (student-led)
- Clean, structured, readable Markdown
- Support for diagrams, code, and interactive pacing
---
## Presentation Structure (MANDATORY)
### Slide Separation
- `#` → Presentation title slide
- `##` → New main slide (new horizontal slide)
- `###` → Sub-slide (vertical navigation)
---
### Standard Flow
1. Title Slide
	-  Title after `#`
	-  By default the same as the filename; where the conventions name files by a pattern, the readable name of the lesson
		-  Example
			-  filename: `Ex - Android - Jetpack Navigation 3`
			-  title: `# Ex - Android - Jetpack Navigation 3`
	-  `##fragment` on the next line
	-  Short description after that (teaser)
2. Continue with sub-slides (vertical navigation)
3. Two Introduction Slides
4. Problem-based explanation
5. Continue with main slide (horizontal navigation)
6. Concept introduction
7. How it works
8. Continue with main slide (horizontal navigation)
9. Modern usage / examples
10. Continue with main slide (horizontal navigation)
11. Summary
12. Continue with main slide (horizontal navigation)
13. Questions - Slide
	- with title 'Questions ?'
	- with the image `![[Pasted image 20240424074417.png]]`
	- you can trust that this image exists in the target-vaults' assets-folder
14. Continue with main slide (horizontal navigation)
15. References - Slide
	- with the title 'References'
	- with a non-quote bullet-point-list of raw-links of web-pages you've used during gathering information about the topic and a few links where the pupils may continue investigating on their own
16. Continue with main slide (horizontal navigation)
17. Optional deep dives
---
## Didactic Principle
Always follow this storytelling:
1. Problem
	1. Why did we need this?
	2. What did we do before?
2. Historical motivation
	1. “someone invented…”
	2. "Because of that other thing, we needed something new..."
3. Mechanism / concept
4. Current usage
---
## Reveal.js Extensions
### Fragments (Step-by-step reveal)
Use:
```
##fragment
This is a test ##fragment
```
Effect:
- Pauses presentation
- Reveals content step-by-step
- Is hidden/unused in non-presentation mode
	- So it won't clutter up the text in any way
Rules:
- Use `##fragment` mostly on a new line
- Exception to that is when being used in a bullet-list. Then you may use it at the end of each line like so: `> - This is a line ##fragment`
- Use it to direct the flow of attention of the pupils
	- Each 'stop' has to be after a small, manageable bite of information has been revealed
	- During this stop the teacher may or may not emphasize the information or go on a tangent. When the teacher is done, he/she will advance the presentation
	- Always put one between the title of a presentation and the sub-title
- Always insert a `##fragment` right after a `##separator`
---
### Side-by-Side Layout (VERY IMPORTANT)
Used for 16:9 screens since md has its strengths in vertical presentation and projectors and digital whiteboards don't.

Syntax:
```
##side-by-side-start
Left content
##separator
Right content
##side-by-side-end

##side-by-side-start
Left content
##separator
Center content
##separator
Right content
##side-by-side-end
```
Rules:
- No nesting
- `##side-by-side-start`, `side-by-side-end` and `##separator` have to be on their own line (always insert a newline before)
- `##side-by-side-start` ALWAYS has to be followed by at least a single `##separator` AND a `##side-by-side-end` ON THE SAME PAGE
	- a `##` or `###` title would make a page-break
	- everything other than that is considered a broken layout - avoid that at all cost
- Can have multiple columns
- Falls back to vertical layout in normal view
---
## Markdown Rules (STRICT)
### Allowed Headings Inside Slides
- Only `####` allowed inside slides

Forbidden:
- `#`, `##`, `###` inside slide content
---
### Layout rules
After an image or code-fence, make a newline and a `##fragment` followed by a quoted or unquoted bullet-point with an explanation of that image or code.

Example:
```
## Title
> This is an image
![[image.jpg]]
 
##fragment
- An explanation for the image
```
---
### No Horizontal Lines between slides
Do NOT use:
```
---
```
## No Backslashes for `newline`
Do NOT use:
```
 \
```
as a newline character or to split strings.
## No special dashes
Do NOT use:
```
—
```
Use a normal minus sign `-`.

---
### Quotes for Emphasis
Strict: In markdown quotes HAVE to be followed by an empty line.

Use:
```
> Important statement
> another one (and it will be centered)

continue here
---

> - This is an important message
> - This is as well (and it will be left-aligned)
   
continue here
---

> - concept 1 point 1
> - concept 1 point 2
   
- concept 2 point 1
 
> - concept 3 point 1
```
- This will create a box around the text separating it from normal bullet-text.
- Place normal bullet text between quoted bullet texts to achieve an optical separation (i.e. to denote three different steps).
- Non-bullet quotes will be centered individually and thus will start in different columns when placed on multiple lines
- Bullet quotes will be left-aligned and thus start all in the same column
Rules:
- Quotes should not have more than 7 lines or bullets
---
## Obsidian Features

### Wiki Links
#### Files
```
[[file-name]]
```
#### Images
Images can be post-fixed with `|WIDTH[xHEIGHT]`. Height is optional. Forces the image to display in such a size in all views. So if you'd like to have an image display smaller than it is, or multiple images that are not quite the same size to display like they are, use that. Sizes are in px.
```
![[image.png]]
![[image.png|50]]
![[image.png|200x24]]
```
---
### Callouts (Important for teaching!)
Example:
```
> [!note]
> Content
```

Use for:
- Hints
- Warnings
- Explanations

Options are: `note, warning, tip, quote, abstract, info, todo, success, question, failure, danger, bug, example`
No callout nesting!

---

## Code Blocks

Use Shiki-supported languages, which are (here is a full list as of 2026-04-01):
`abap,actionscript-3,ada,angular-html,angular-ts,apache,apex,apl,applescript,ara,asciidoc,asm,astro,awk,ballerina,bat,beancount,berry,bibtex,bicep,bird2,blade,bsl,c,c3,cadence,cairo,clarity,clojure,cmake,cobol,codeowners,codeql,coffee,common-lisp,coq,cpp,crystal,csharp,css,csv,cue,cypher,d,dart,dax,desktop,diff,docker,dotenv,dream-maker,edge,elixir,elm,emacs-lisp,erb,erlang,fennel,fish,fluent,fortran-fixed-form,fortran-free-form,fsharp,gdresource,gdscript,gdshader,genie,gherkin,git-commit,git-rebase,gleam,glimmer-js,glimmer-ts,glsl,gn,gnuplot,go,graphql,groovy,hack,haml,handlebars,haskell,haxe,hcl,hjson,hlsl,html,html-derivative,http,hurl,hxml,hy,imba,ini,java,javascript,jinja,jison,json,json5,jsonc,jsonl,jsonnet,jssm,jsx,julia,just,kdl,kotlin,kusto,latex,lean,less,liquid,llvm,log,logo,lua,luau,make,markdown,marko,matlab,mdc,mdx,mermaid,mipsasm,mojo,moonbit,move,narrat,nextflow,nextflow-groovy,nginx,nim,nix,nushell,objective-c,objective-cpp,ocaml,odin,openscad,pascal,perl,php,pkl,plsql,po,polar,postcss,powerquery,powershell,prisma,prolog,proto,pug,puppet,purescript,python,qml,qmldir,qss,r,racket,raku,razor,reg,regexp,rel,riscv,ron,rosmsg,rst,ruby,rust,sas,sass,scala,scheme,scss,sdbl,shaderlab,shellscript,shellsession,smalltalk,solidity,soy,sparql,splunk,sql,ssh-config,stata,stylus,surrealql,svelte,swift,system-verilog,systemd,talonscript,tasl,tcl,templ,terraform,tex,toml,ts-tags,tsv,tsx,turtle,twig,typescript,typespec,typst,v,vala,vb,verilog,vhdl,viml,vue,vue-html,vue-vine,vyper,wasm,wenyan,wgsl,wikitext,wit,wolfram,xml,xsl,yaml,zenscript,zig,ansi`

Example:
```bash
docker run nginx
```
Rules:
- Prefer `bash` for
	- docker commands
	- dockerfiles
- Prefer `toml` for
	- config files like `.env` files
---
## Diagrams
Preferred tool: PlantUML

Example:
```plantuml
@startuml
Alice -> Bob: Hello
@enduml
```
Supported tools are: `PlantUML, Mermaid`

---
## Icons
Use Unicode icons from predefined set.

# →✅❌❓❗⚠️☢️💡⭐🔔🔥💥🚨🚩❄
# 🏠⚙️🛠️🧭🔗🗓️✏️🔒🌐🚧☁️🍪💳🩹⏰📦🗃️
# 🖥️💻⌨️📡🖨️🔌🔋🪫📎📭
# 👉👈✌👍👎👌💪🤝
# 😬😄😇🤫😍😳🗣️👥
# 🙋🙎🤦🙅🙇
# 🧠🫀👀👂👃 👄👅💔
# 🚀📉📈📊🚪🔁🌍🎯📌⚗️⚓🗳️🏖️🪚🏁📋©️👑📶🎫💼📁🕸️♻️💰🎹🧾💤☕🎲🧩🏆👓💭💬🌞 ⛅🌈

Examples:
- ⚠️ warning
- 💡 idea
- 🚀 performance
- 🔒 security
- ⚙️ settings
- 🛠️ config
- 👀 look
- 👉 bullet
- 🤝 done
---
## Design Guidelines
- Avoid long slides
- Use side-by-side before content gets too long
- When having code-fences, prefer to put them in a side-by-side, since code tends to be slim horizontally
- Then optimize for:
	- Projector
	- Digital whiteboard
	- Tablets / phones
---
## Pedagogical Notes
- Slides must work WITHOUT presentation mode
- Fragments are ignored in document mode
- Side-by-side becomes vertical stacking
---
## SafeLearn Platform Features
- Authentication-based content delivery
- Role-based visibility (teacher vs student)
- Time-based visibility
- Mobile-friendly UI
---
## Summary
A SafeLearn presentation is:
- Markdown-based
- Obsidian-enhanced
- Reveal.js-compatible
- Dual-purpose (presentation + learning)