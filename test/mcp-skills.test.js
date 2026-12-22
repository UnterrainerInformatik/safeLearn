/**
 * The skills an instance hands out (`skill-distribution`): the core skills in
 * the repository's `skills/` each in the Agent Skills layout, and the loader
 * over core and an instance's folder - the layout check, the collision rule,
 * the content version, the instance's conventions, and the bundle a client
 * installs. The material skills share one section on where files go, and their
 * scripts take a file of any name in any folder (needs `python3`).
 *
 * No server: the loader reads folders of the check's own and the repository's
 * `skills/`. The same skills over the protocol, an edit included, are in
 * `test/mcp-endpoint.test.js`.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";

import { parsePageName } from "../material-names.js";
import { coreSkillsDir, conventionsFileName, createSkillSource, loadConventions, loadSkills, originFileName, skillBundle, skillFrontMatter, skillManifest } from "../middlewares/mcp/skills.js";

const temporaryDirs = [];
afterEach(() => {
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-skills-"));
  temporaryDirs.push(dir);
  return dir;
}

/** Writes `files` (`{ relative: content }`) under `root`. */
function write(root, files) {
  for (const [relative, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    fs.writeFileSync(path.join(root, relative), content);
  }
}

const skillMd = (name, description = `The ${name} skill.`) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`;

/** The warnings `fn` logs, while it runs. */
function warningsOf(fn) {
  const original = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    return { result: fn(), warnings };
  } finally {
    console.warn = original;
  }
}

describe("the core skills", () => {
  const expected = [
    "generate-exercise",
    "generate-handout",
    "generate-homework",
    "generate-lesson-plan",
    "generate-online-test-questions",
    "generate-presentation",
    "generate-shorttest",
    "generate-test",
    "import-student-photos",
    "maintain-material",
    "translate-material",
  ];

  test("are the eleven that target safeLearn, each with valid SKILL.md front matter", () => {
    const folders = fs.readdirSync(coreSkillsDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    assert.deepEqual(folders, expected);
    for (const name of folders) {
      const front = skillFrontMatter(fs.readFileSync(path.join(coreSkillsDir, name, "SKILL.md"), "utf8"));
      assert.equal(front?.name, name, `${name}: name equals the folder`);
      assert.ok(typeof front.description === "string" && front.description.length > 20, `${name}: has a description`);
    }
    const { result } = warningsOf(() => loadSkills({ instanceDir: null }));
    assert.deepEqual(result.map((skill) => skill.name), expected);
    assert.ok(result.every((skill) => skill.set === "core"));
  });

  test("assume no teacher's repository layout and carry no credentials", () => {
    for (const skill of loadSkills()) {
      for (const file of skill.files) {
        assert.doesNotMatch(file.path, /credential|\.env|secret/i, `${skill.name}/${file.path}`);
        if (!file.path.endsWith(".md")) continue;
        const text = file.content.toString("utf8");
        assert.doesNotMatch(text, /teachers\.md|<kürzel>|(?<!~\/)\.claude\/skills\/|credentials/, `${skill.name}/${file.path}`);
      }
    }
  });

  test("let the question skill take the format from the server", () => {
    const skill = loadSkills().find((candidate) => candidate.name === "generate-online-test-questions");
    const text = skill.files.find((file) => file.path === "SKILL.md").content.toString("utf8");
    assert.match(text, /get_question_format/);
    assert.match(text, /check_questions/);
    assert.ok(!skill.files.some((file) => file.path === "question-import-format.md"), "no copy of the format to drift from the server's");
  });
});

/** The core skills that write or look for teaching material. */
const materialSkills = [
  "generate-exercise",
  "generate-handout",
  "generate-homework",
  "generate-online-test-questions",
  "generate-presentation",
  "generate-shorttest",
  "generate-test",
  "maintain-material",
  "translate-material",
];

describe("the material skills", () => {
  const textOf = (name) => fs.readFileSync(path.join(coreSkillsDir, name, "SKILL.md"), "utf8");

  test("carry the same section on where files go, ahead of their own steps", () => {
    const sections = materialSkills.map((name) => {
      const text = textOf(name);
      const section = /^## Where files go\n[^]*?(?=^## )/m.exec(text);
      assert.ok(section, `${name}: has the section`);
      assert.equal(text.match(/^## /m)?.index, section.index, `${name}: it is the first section`);
      return section[0];
    });
    for (const [index, section] of sections.entries()) assert.equal(section, sections[0], `${materialSkills[index]}: differs from ${materialSkills[0]}`);
    for (const hint of [/get_conventions/, /they win/, /\*\*default\*\*/, /full target path/, /\(<position>\) <Title> \(<KIND>\)\.md/, /generate-presentation\/names-and-links\.md/]) assert.match(sections[0], hint);
  });

  test("share one text on names and links: the pattern, and what happens to the links when a file name is taken", () => {
    const text = fs.readFileSync(path.join(coreSkillsDir, "generate-presentation", "names-and-links.md"), "utf8");
    for (const hint of [/\(04\) State Hoisting \(EXE\)\.md/, /tell the teacher/, /check_references/, /change no other/]) assert.match(text, hint);
    assert.ok(text.includes("`[[(01) Basics (PRES)|JPA basics]]` becomes `[[TOPICS/WMC 4/JPA/(01) Basics (PRES)|JPA basics]]`"));
    // Every kind the text names is one the navigation tree reads.
    const kinds = [...text.matchAll(/^\| `([A-Z]+)`/gm)].map((match) => match[1]);
    assert.ok(kinds.length >= 8);
    for (const kind of kinds) assert.equal(parsePageName(`(04) Title (${kind}).md`).kind, kind);
  });

  test("write questions per unit into the unit's own category, four at most unless told otherwise", () => {
    const section = /^### Questions for a unit\n[^]*?(?=^## )/m.exec(textOf("generate-online-test-questions"))?.[0] ?? "";
    for (const hint of [/Never invent one/, /list_questions/, /4 per unit/, /only as many as are missing/, /all files of the unit/]) assert.match(section, hint);
  });

  test("ask for the scope of a waiting online test before they write its questions (assessments-from-planning)", () => {
    const section = /^### Questions for a planned online test\n[^]*?(?=^## )/m.exec(textOf("generate-online-test-questions"))?.[0] ?? "";
    for (const hint of [/questions-missing/, /get_lesson_log/, /Ask for the scope first/, /set_planned_setup/, /exactly the categories/]) assert.match(section, hint);
  });

  test("the lesson plan skill plans graded work as its curriculum item, not as a text (assessments-from-planning)", () => {
    const text = textOf("generate-lesson-plan");
    for (const hint of [/never as a text/, /\{ itemId \}/, /set_planned_setup/, /with its units/, /readiness/]) assert.match(text, hint);
  });
});

const python = spawnSync("python3", ["--version"]).status === 0;

describe("the skills' scripts take a file of any name in any folder", { skip: !python && "python3 is not installed" }, () => {
  const skillFile = (...parts) => path.join(coreSkillsDir, ...parts);
  /** Runs a skill's script without leaving bytecode in the skill's folder. */
  const run = (skill, script, args, env = {}) => {
    const result = spawnSync("python3", [skillFile(skill, "scripts", script), ...args], {
      encoding: "utf8",
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8", ...env },
    });
    return { status: result.status, out: result.stdout + result.stderr };
  };
  /** `text` under the default name and under a unit's name in `TOPICS/WMC 4`. */
  const bothNames = (text, defaultName, unitName) => {
    const root = temporaryDir();
    write(root, { [defaultName]: text, [`TOPICS/WMC 4/${unitName}`]: text });
    return [path.join(root, defaultName), path.join(root, "TOPICS", "WMC 4", unitName)];
  };

  const homework = () => fs.readFileSync(skillFile("generate-homework", "Hausübung 1 - 3AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24.md"), "utf8");

  test("build_homework.py", () => {
    for (const file of bothNames(homework(), "Hausübung 1 - 3AHIF - Ausgabe 2026-11-10 - Abgabe 2026-11-24 (HW).md", "Java (08) Club (HW).md")) {
      const { status, out } = run("generate-homework", "build_homework.py", [file, "--check"]);
      assert.equal(status, 0, out);
      assert.doesNotMatch(out, /WARNING|ERROR/);
    }
  });

  test("build_homework.py reports a class and a date nobody states, and takes them as options", () => {
    const text = homework().replace(/^klasse:.*\n/m, "").replace(/^ausgabe:.*\n/m, "").replace(/^# .*$/m, "# Hausübung 1 - %%var CLASS%% - Ausgabe %%var DATE%% - Abgabe %%var DUE_DATE%%");
    const [, file] = bothNames(text, "default.md", "Java (08) Club (HW).md");
    const missing = run("generate-homework", "build_homework.py", [file, "--check"]);
    assert.equal(missing.status, 1);
    assert.match(missing.out, /'klasse' is not known/);
    assert.match(missing.out, /'ausgabe' is not known/);
    const given = run("generate-homework", "build_homework.py", [file, "--check", "--klasse", "3AHIF", "--ausgabe", "2026-11-10"]);
    assert.equal(given.status, 0, given.out);
  });

  test("build_homework.py refuses a title that contradicts the front matter", () => {
    const [, file] = bothNames(homework().replace("klasse: 3AHIF", "klasse: 4BHIF"), "default.md", "Java (08) Club (HW).md");
    const { status, out } = run("generate-homework", "build_homework.py", [file, "--check"]);
    assert.equal(status, 1);
    assert.match(out, /the title says klasse '3AHIF', but it is '4BHIF'/);
  });

  test("build_handout.py, finding its layout beside itself and writing to --out", () => {
    const text = '---\ntitle: "JPA"\nsubject: "WMC 4"\nlang: en\nfooter: "WMC 4"\n---\n\n# Queries\n\nText.\n';
    const bin = temporaryDir();
    // Stands in for pandoc: checks the defaults file is there and writes the output it is told to.
    fs.writeFileSync(
      path.join(bin, "pandoc"),
      '#!/bin/sh\nwhile [ $# -gt 0 ]; do case "$1" in --defaults) [ -f "$2" ] || exit 9;; -o) echo pdf > "$2";; esac; shift; done\n'
    );
    for (const tool of ["pdftotext", "pdfinfo"]) fs.writeFileSync(path.join(bin, tool), "#!/bin/sh\n");
    for (const tool of fs.readdirSync(bin)) fs.chmodSync(path.join(bin, tool), 0o755);
    const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}` };
    for (const file of bothNames(text, "(04) JPA (HAND).md", "JPA (04) Queries (HAND).md")) {
      const beside = run("generate-handout", "build_handout.py", [file], env);
      assert.equal(beside.status, 0, beside.out);
      assert.ok(fs.existsSync(file.replace(/\.md$/, ".pdf")), "the PDF lands beside the source");
      const out = temporaryDir();
      assert.equal(run("generate-handout", "build_handout.py", [file, "--out", out], env).status, 0);
      assert.deepEqual(fs.readdirSync(out), [path.basename(file).replace(/\.md$/, ".pdf")]);
    }
  });

  test("build_shorttest_pdf.py takes class and date from --var, the front matter, the title or the name", () => {
    const script = [
      "import json, sys",
      "from pathlib import Path",
      "sys.path.insert(0, sys.argv[1])",
      "import build_shorttest_pdf as b",
      "t = '@@@ teacher\\n#### Kurztest 1 - %%var CLASS%% - %%var DATE%% (Gruppe A)\\n'",
      "n = Path('Java (03) Essentials (Gruppe A) (STST).md')",
      "print(json.dumps([",
      "  b.variables(Path('Kurztest 1 aus POSE3-OO - 3BHIF - 2026-10-19 (Gruppe A).md'), t, {}),",
      "  b.variables(n, '---\\nklasse: 3BHIF\\ndatum: 2026-10-19\\n---\\n' + t, {}),",
      "  b.variables(n, '#### Kurztest 1 - 3BHIF - 2026-10-19 (Gruppe A)\\n', {}),",
      "  b.variables(n, t, {'CLASS': '3BHIF', 'DATE': '19.10.2026'}),",
      "  b.variables(n, t, {}),",
      "]))",
      "b.check(n, t, {})",
    ].join("\n");
    const result = spawnSync("python3", ["-c", script, skillFile("generate-shorttest", "scripts")], {
      encoding: "utf8",
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8" },
    });
    const known = { CLASS: "3BHIF", DATE: "19.10.2026" };
    assert.deepEqual(JSON.parse(result.stdout.split("\n")[0]), [known, known, known, known, {}], result.stderr);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /handout variables without a value: CLASS, DATE/);
  });

  test("build_test_pdf.py asks for the variables nobody gives a value, and for nothing else", () => {
    const template = fs.readFileSync(skillFile("generate-test", "test-template.md"), "utf8");
    const [named, unit] = bothNames(template, "Test - 4AHIF - 2026-04-20 - Compose.md", "Compose (05) Habit Tracker (MTST).md");
    // `true` stands in for pandoc: the papers are refused before it is needed.
    const missing = (file) => /ERROR: handout variables without a value: ([^-]*) -/.exec(run("generate-test", "build_test_pdf.py", [file, "--pandoc", "true"]).out)?.[1];
    assert.equal(missing(named), "FRANKLYN_PIN, SUBMISSION_LINK");
    assert.equal(missing(unit), "CLASS, DATE, FRANKLYN_PIN, SUBMISSION_LINK");
  });

  test("check_test.py", () => {
    const template = fs.readFileSync(skillFile("generate-test", "test-template.md"), "utf8");
    const title = "Android Jetpack Compose & Navigation 3";
    for (const file of bothNames(template, `Test - 4AHIF - 2026-04-20 - ${title} (MTST).md`, "Compose (05) Habit Tracker (MTST).md")) {
      const { status, out } = run("generate-test", "check_test.py", [file]);
      assert.equal(status, 0, out);
      assert.match(out, /0 error\(s\), 0 warning\(s\)/);
    }
    const [, bare] = bothNames(template.replace(/^#### Test - .*$/m, `#### Test - ${title}`), "x.md", "Compose (05) Habit Tracker (MTST).md");
    const { out } = run("generate-test", "check_test.py", [bare]);
    assert.match(out, /heading-without-class/);
    assert.match(out, /heading-without-date/);
  });

  test("check_questions.py, with several units in one file", () => {
    const question = (n) =>
      `## Frage zu Einheit ${n}\nen: Question on unit ${n}\ntype: multichoiceset\n\n### de\n\nWas stimmt in Einheit ${n}? (1 richtige Antwort)\n\n- [x] A${n}\n- [ ] B${n}\n- [ ] C${n}\n- [ ] D${n}\n\n` +
      `### en\n\nWhat is true in unit ${n}? (1 correct answer)\n\n- [x] A${n}\n- [ ] B${n}\n- [ ] C${n}\n- [ ] D${n}\n\n`;
    const category = (name) => `# WMC 4 / JPA / ${name}\nen: WMC 4 / JPA / ${name}\n\n`;
    const text = `---\nformat: safelearn-questions/1\n---\n\n${category("(04) Queries")}${question(4)}${category("(05) Panache")}${question(5)}`;
    const categories = path.join(temporaryDir(), "format.md");
    fs.writeFileSync(categories, "## Existing categories\n\n- WMC 4 / JPA / (04) Queries — WMC 4 / JPA / (04) Queries\n- WMC 4 / JPA / (05) Panache — WMC 4 / JPA / (05) Panache\n");
    for (const file of bothNames(text, "Fragen - 2026-12-15 - JPA.md", "JPA (04), (05).md")) {
      const { status, out } = run("generate-online-test-questions", "check_questions.py", [file, "--categories", categories]);
      assert.equal(status, 0, out);
      assert.match(out, /2 questions \(2 multichoiceset\) - 0 errors, 0 warnings/);
    }
  });

  test("check_slides.py and check_exercise.py, with the code in a linked repository", () => {
    const deck =
      "# Ex - JPA - Queries\n##fragment\nA teaser.\n\n## Setup\n```bash\ngit clone https://github.com/HTL-LEO-WMC/x.git\n```\n##fragment\n- Clones the code.\n" +
      "\nThe end state: https://github.com/HTL-LEO-WMC/x/tree/final-code/queries\n\n## Questions ?\n![[Pasted image 20240424074417.png]]\n\n## References\n- https://quarkus.io\n";
    for (const file of bothNames(deck, "Ex - JPA - Queries.md", "JPA (04) Queries (EXE).md")) {
      const slides = run("generate-presentation", "check_slides.py", [file]);
      assert.equal(slides.status, 0, slides.out);
      assert.doesNotMatch(slides.out, /filename/);
      const exercise = run("generate-exercise", "check_exercise.py", [file]);
      assert.equal(exercise.status, 0, exercise.out);
      assert.doesNotMatch(exercise.out, /no-starter-code|no-final-code|filename/);
    }
    const [, bare] = bothNames(deck.replaceAll(/https:\/\/github\S*/g, "<STARTER-REPO-URL>"), "x.md", "JPA (04) Queries (EXE).md");
    assert.match(run("generate-exercise", "check_exercise.py", [bare]).out, /no-starter-code[^]*no-final-code|no-final-code[^]*no-starter-code/);
  });
});

describe("the photo import skill", () => {
  test("carries a byte-identical copy of the project's WebUntis export script", () => {
    const copy = fs.readFileSync(path.join(coreSkillsDir, "import-student-photos", "webuntis-photos.js"));
    const original = fs.readFileSync(path.join(coreSkillsDir, "..", "tools", "webuntis-photos.js"));
    assert.ok(copy.equals(original), "skills/import-student-photos/webuntis-photos.js differs from tools/webuntis-photos.js - copy it again");
  });

  test("uploads the file straight from disk and steers the import with the tools", () => {
    const text = fs.readFileSync(path.join(coreSkillsDir, "import-student-photos", "SKILL.md"), "utf8");
    for (const name of ["begin_photo_import", "get_photo_import", "confirm_photo_import", "discard_photo_import", "--data-binary"]) {
      assert.ok(text.includes(name), name);
    }
  });
});

describe("the loader", () => {
  test("offers an instance's skills beside the core skills, each marked with its set", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test") });
    write(instance, { "grade-da/SKILL.md": skillMd("grade-da"), "grade-da/rules/guide.md": "# Guide\n" });
    const skills = loadSkills({ coreDir: core, instanceDir: instance });
    assert.deepEqual(skillManifest(skills).map(({ name, set }) => [name, set]), [["generate-test", "core"], ["grade-da", "instance"]]);
    assert.deepEqual(skills[1].files.map((file) => file.path), ["SKILL.md", "rules/guide.md"]);
  });

  test("skips an extension named like a core skill, and logs it", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test", "The core one.") });
    write(instance, { "generate-test/SKILL.md": skillMd("generate-test", "The instance's one.") });
    const { result, warnings } = warningsOf(() => loadSkills({ coreDir: core, instanceDir: instance }));
    assert.deepEqual(result.map(({ name, set, description }) => [name, set, description]), [["generate-test", "core", "The core one."]]);
    assert.ok(warnings.some((line) => line.includes("generate-test") && line.includes("core skill")));
  });

  test("refuses a folder without SKILL.md, and one with a SKILL.md lacking its front matter, naming both", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(instance, {
      "no-skill-md/notes.md": "# Notes\n",
      "no-front/SKILL.md": "# Just a heading\n",
      "wrong-name/SKILL.md": skillMd("another-name"),
      "good-one/SKILL.md": skillMd("good-one"),
    });
    const { result, warnings } = warningsOf(() => loadSkills({ coreDir: core, instanceDir: instance }));
    assert.deepEqual(result.map((skill) => skill.name), ["good-one"]);
    for (const folder of ["no-skill-md", "no-front", "wrong-name"]) assert.ok(warnings.some((line) => line.includes(folder)), folder);
  });

  test("never offers a credential file or a hidden file, but the template beside it", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(instance, {
      "check-da-aba/SKILL.md": skillMd("check-da-aba"),
      "check-da-aba/env/check-da-aba.env-template": "LEOWIKI_USER=\nLEOWIKI_PASS=\n",
      "check-da-aba/env/check-da-aba.env": "LEOWIKI_USER=someone\nLEOWIKI_PASS=secret\n",
      "check-da-aba/.htl-dev-credentials": "SAFELEARN_PASS=secret\n",
    });
    const [skill] = loadSkills({ coreDir: core, instanceDir: instance });
    assert.deepEqual(skill.files.map((file) => file.path), ["SKILL.md", "env/check-da-aba.env-template"]);
    assert.ok(!JSON.stringify(skillBundle(skill, "https://htl.dev")).includes("secret"));
  });

  test("offers the core skills alone without an instance folder", () => {
    const core = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test") });
    assert.deepEqual(loadSkills({ coreDir: core, instanceDir: path.join(core, "missing") }).map((skill) => skill.name), ["generate-test"]);
  });

  test("changes a skill's version when any of its files changes, and only then", () => {
    const core = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test"), "generate-test/template.md": "# One\n" });
    const first = loadSkills({ coreDir: core })[0].version;
    assert.equal(loadSkills({ coreDir: core })[0].version, first, "unchanged files, the same version");
    write(core, { "generate-test/template.md": "# Two\n" });
    const second = loadSkills({ coreDir: core })[0].version;
    assert.notEqual(second, first, "an edit to a supporting file is a new version");
    write(core, { "generate-test/extra.md": "# Extra\n" });
    assert.notEqual(loadSkills({ coreDir: core })[0].version, second, "a new file is a new version");
  });
});

describe("the skill source a server asks on every request", () => {
  test("reads the folders again only when a file changed, and then shows the change", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test") });
    write(instance, { "grade-da/SKILL.md": skillMd("grade-da", "First.") });
    const source = createSkillSource({ coreDir: core, instanceDir: instance });
    const first = source();
    assert.equal(source(), first, "unchanged folders answer the skills read before");
    write(instance, { "grade-da/SKILL.md": skillMd("grade-da", "Second, longer.") });
    const second = source();
    assert.notEqual(second, first);
    assert.equal(second.find((skill) => skill.name === "grade-da").description, "Second, longer.");
    write(instance, { "new-one/SKILL.md": skillMd("new-one") });
    assert.ok(source().some((skill) => skill.name === "new-one"), "a new skill shows on the next listing");
  });
});

describe("the instance's conventions", () => {
  test("are the text as it is now: present, edited between two calls, gone again", () => {
    const instance = temporaryDir();
    assert.equal(loadConventions(instance), null, "an instance that states none");
    write(instance, { [conventionsFileName]: "\uFEFF# Conventions\n\nFirst.\n" });
    assert.equal(loadConventions(instance), "# Conventions\n\nFirst.");
    write(instance, { [conventionsFileName]: "# Conventions\n\nSecond.\n" });
    assert.equal(loadConventions(instance), "# Conventions\n\nSecond.");
    write(instance, { [conventionsFileName]: "\n" });
    assert.equal(loadConventions(instance), null, "an empty file states none");
  });

  test("are none without an instance folder, silently", () => {
    const { result, warnings } = warningsOf(() => [loadConventions(null), loadConventions(path.join(temporaryDir(), "missing"))]);
    assert.deepEqual(result, [null, null]);
    assert.deepEqual(warnings, []);
  });

  test("count as none when the file cannot be read, and the log names it once", () => {
    const instance = temporaryDir();
    // A folder of that name cannot be read as a file by any user, root included.
    fs.mkdirSync(path.join(instance, conventionsFileName));
    const { result, warnings } = warningsOf(() => [loadConventions(instance), loadConventions(instance)]);
    assert.deepEqual(result, [null, null]);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes(path.join(instance, conventionsFileName)));
  });

  test("are never offered as a skill", () => {
    const core = temporaryDir();
    const instance = temporaryDir();
    write(instance, { [conventionsFileName]: skillMd("conventions"), "grade-da/SKILL.md": skillMd("grade-da") });
    const { result, warnings } = warningsOf(() => loadSkills({ coreDir: core, instanceDir: instance }));
    assert.deepEqual(result.map((skill) => skill.name), ["grade-da"]);
    assert.ok(!JSON.stringify(result.map((skill) => skill.files.map((file) => file.path))).includes(conventionsFileName));
    assert.deepEqual(warnings, []);
  });
});

describe("a bundle", () => {
  test("carries every file, text as text and anything else as base64, and its origin", () => {
    const core = temporaryDir();
    write(core, { "generate-test/SKILL.md": skillMd("generate-test"), "generate-test/logo.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]) });
    const [skill] = loadSkills({ coreDir: core });
    const bundle = skillBundle(skill, "https://htl.dev");
    assert.equal(bundle.installTo, "~/.claude/skills/generate-test/");
    const byPath = Object.fromEntries(bundle.files.map((file) => [file.path, file]));
    assert.equal(byPath["SKILL.md"].encoding, "utf8");
    assert.equal(byPath["logo.png"].encoding, "base64");
    assert.deepEqual(Buffer.from(byPath["logo.png"].content, "base64"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]));
    assert.deepEqual(JSON.parse(byPath[originFileName].content), { instance: "https://htl.dev", name: "generate-test", set: "core", version: skill.version });
  });
});
