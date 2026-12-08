/**
 * The skills an instance hands out (`skill-distribution`): the core skills in
 * the repository's `skills/` each in the Agent Skills layout, and the loader
 * over core and an instance's folder - the layout check, the collision rule,
 * the content version, and the bundle a client installs.
 *
 * No server: the loader reads folders of the check's own and the repository's
 * `skills/`. The same skills over the protocol, an edit included, are in
 * `test/mcp-endpoint.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";

import { coreSkillsDir, createSkillSource, loadSkills, originFileName, skillBundle, skillFrontMatter, skillManifest } from "../middlewares/mcp/skills.js";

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
    "generate-online-test-questions",
    "generate-presentation",
    "generate-shorttest",
    "generate-test",
    "import-student-photos",
    "translate-material",
  ];

  test("are the nine that target safeLearn, each with valid SKILL.md front matter", () => {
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
