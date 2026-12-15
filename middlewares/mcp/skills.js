/**
 * The skills an instance hands to connected clients (`skill-distribution`,
 * design D6).
 *
 * Two sets: the core skills in the repository's `skills/` - shipped with the
 * application version, so a skill always matches the server it describes -
 * and the instance's extensions in `SKILLS_DIR`, a folder the deployment
 * mounts read-only, apart from the corpus. Each skill is a folder in the Agent
 * Skills layout: a `SKILL.md` with `name` and `description` front matter, plus
 * any files beside it. A folder without a valid `SKILL.md` is not offered, and
 * an extension named like a core skill is skipped: the core skill wins. Both
 * are named in the log, once per problem.
 *
 * The folders are read anew on every listing - they are small - so an edit to
 * an extension shows on the next listing without a restart. Nothing here ever
 * writes to either folder.
 *
 * Beside its extensions an instance may keep `CONVENTIONS.md`: where its
 * teaching material lies, how files are named and how the question pool is laid
 * out. It is prose for the client's LLM, never a skill (only folders are), and
 * is read on every call.
 */

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { parse as parseYaml } from "yaml";

/** The repository's core skills. */
export const coreSkillsDir = path.join(import.meta.dirname, "..", "..", "skills");

/** The name of the file an installed copy carries its origin in. */
export const originFileName = ".safelearn-skill.json";

/** The file in the instance's skills folder that states its conventions for material. */
export const conventionsFileName = "CONVENTIONS.md";

/** A skill name as the Agent Skills layout allows it: lowercase letters, digits and hyphens. */
const namePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const logged = new Set();

/** Logs `message` once per process, so a broken skill read on every listing does not flood the log. */
function logOnce(message) {
  if (logged.has(message)) return;
  logged.add(message);
  console.warn(`[mcp] ${message}`);
}

/** The front matter of a `SKILL.md`, or null when it has none or it is not a mapping. */
export function skillFrontMatter(text) {
  const match = String(text).replace(/^﻿/, "").match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) return null;
  try {
    const parsed = parseYaml(match[1]);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Every file of the folder `dir`, recursively, as paths relative to it with `/`, sorted; hidden entries and caches left out. */
function filesOf(dir, prefix = "") {
  const entries = fs.readdirSync(path.join(dir, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    // Hidden files, caches and real credential files never leave the instance;
    // a skill carries a credential's template (`*.env-template`) only (design D8).
    if (entry.name.startsWith(".") || entry.name === "__pycache__" || entry.name.endsWith(".env")) continue;
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...filesOf(dir, relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files.sort();
}

/** The content version of a skill: SHA-256 over its sorted file paths and their contents. */
export function skillVersion(files) {
  const hash = createHash("sha256");
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    hash.update(file.path);
    hash.update("\0");
    hash.update(file.content);
    hash.update("\0");
  }
  return hash.digest("hex");
}

/**
 * The skill in the folder `dir` of set `set`, or a refusal `{ refused }` naming
 * why it is not offered.
 */
function readSkill(dir, set) {
  const folder = path.basename(dir);
  const skillFile = path.join(dir, "SKILL.md");
  if (!fs.existsSync(skillFile)) return { refused: `skill folder ${dir} has no SKILL.md and is not offered.` };
  const front = skillFrontMatter(fs.readFileSync(skillFile, "utf8"));
  if (!front || typeof front.name !== "string" || typeof front.description !== "string" || !front.description.trim()) {
    return { refused: `skill folder ${dir} has a SKILL.md without name and description front matter and is not offered.` };
  }
  if (!namePattern.test(front.name) || front.name !== folder) {
    return { refused: `skill folder ${dir}: the name "${front.name}" in SKILL.md must equal the folder name and use only a-z, 0-9 and hyphens; not offered.` };
  }
  const files = filesOf(dir).map((relative) => ({ path: relative, content: fs.readFileSync(path.join(dir, ...relative.split("/"))) }));
  return {
    skill: {
      name: front.name,
      set,
      description: front.description.trim(),
      dir,
      files,
      version: skillVersion(files),
    },
  };
}

/** The skills of one set's folder, sorted by name; a missing folder holds none. */
function readSet(root, set) {
  if (!root || !fs.existsSync(root)) return [];
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (error) {
    logOnce(`the ${set} skills folder ${root} cannot be read: ${error.message}`);
    return [];
  }
  const skills = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const read = readSkill(path.join(root, entry.name), set);
    if (read.refused) logOnce(read.refused);
    else skills.push(read.skill);
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Every skill offered now: the core skills from `coreDir`, then the instance's
 * extensions from `instanceDir` whose name no core skill has.
 */
export function loadSkills({ coreDir = coreSkillsDir, instanceDir = null } = {}) {
  const core = readSet(coreDir, "core");
  const taken = new Set(core.map((skill) => skill.name));
  const instance = readSet(instanceDir, "instance").filter((skill) => {
    if (!taken.has(skill.name)) return true;
    logOnce(`the instance skill "${skill.name}" in ${instanceDir} has the name of a core skill and is skipped; the core skill is offered.`);
    return false;
  });
  return [...core, ...instance];
}

/**
 * The instance's conventions for teaching material as they are now, or null when
 * it states none. A file that is there but cannot be read counts as none and is
 * named in the log, once.
 */
export function loadConventions(instanceDir) {
  if (!instanceDir) return null;
  const file = path.join(instanceDir, conventionsFileName);
  try {
    const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim();
    return text === "" ? null : text;
  } catch (error) {
    if (error.code !== "ENOENT") logOnce(`the instance's conventions ${file} cannot be read: ${error.message}`);
    return null;
  }
}

/** A fingerprint of every file under `root`: path, size and modification time, from `stat` alone. */
function folderFingerprint(root) {
  if (!root || !fs.existsSync(root)) return "";
  const parts = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const stat = fs.statSync(full, { throwIfNoEntry: false });
        if (stat) parts.push(`${full}\0${stat.size}\0${stat.mtimeMs}`);
      }
    }
  };
  walk(root);
  return parts.sort().join("\n");
}

/**
 * `loadSkills` for a server that asks on every request: the skills are read
 * again only when a file of either folder has changed since the last read
 * (by size and modification time), so an edit still shows on the next listing
 * and an unchanged folder costs a walk of `stat` calls, not a read and hash of
 * every file.
 */
export function createSkillSource({ coreDir = coreSkillsDir, instanceDir = null } = {}) {
  let fingerprint = null;
  let skills = [];
  return () => {
    const now = `${folderFingerprint(coreDir)}\n--\n${folderFingerprint(instanceDir)}`;
    if (now !== fingerprint) {
      skills = loadSkills({ coreDir, instanceDir });
      fingerprint = now;
    }
    return skills;
  };
}

/** The manifest of `skills`: what a client compares its installed copies with. */
export function skillManifest(skills) {
  return skills.map(({ name, set, description, version }) => ({ name, set, description, version }));
}

/** Whether `content` reads as UTF-8 text (no NUL byte, decodes without loss). */
function isText(content) {
  if (content.includes(0)) return false;
  return Buffer.from(content.toString("utf8"), "utf8").equals(content);
}

/** The text of the file `relative` of `skill`, or null when it is not text or not there. */
export function skillFileText(skill, relative) {
  const file = skill.files.find((candidate) => candidate.path === relative);
  return file && isText(file.content) ? file.content.toString("utf8") : null;
}

/**
 * A skill as the files a client writes to `~/.claude/skills/<name>/`: every
 * file as text or base64, plus `.safelearn-skill.json` naming the instance and
 * version it came from.
 */
export function skillBundle(skill, instanceUrl) {
  const files = skill.files.map((file) =>
    isText(file.content)
      ? { path: file.path, encoding: "utf8", content: file.content.toString("utf8") }
      : { path: file.path, encoding: "base64", content: file.content.toString("base64") }
  );
  const origin = { instance: instanceUrl, name: skill.name, set: skill.set, version: skill.version };
  files.push({ path: originFileName, encoding: "utf8", content: `${JSON.stringify(origin, null, 2)}\n` });
  return { name: skill.name, set: skill.set, version: skill.version, installTo: `~/.claude/skills/${skill.name}/`, files };
}

/** The URI of a skill file as an MCP resource. */
export function skillResourceUri(skill, relative) {
  return `skill://${skill.set}/${skill.name}/${relative.split("/").map(encodeURIComponent).join("/")}`;
}

/** A file's media type, by its extension, for the resource listing. */
export function mimeTypeOf(relative) {
  const ext = path.extname(relative).toLowerCase();
  return (
    {
      ".md": "text/markdown",
      ".txt": "text/plain",
      ".py": "text/x-python",
      ".sh": "text/x-shellscript",
      ".yaml": "application/yaml",
      ".yml": "application/yaml",
      ".json": "application/json",
      ".tex": "application/x-tex",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".pdf": "application/pdf",
    }[ext] ?? "application/octet-stream"
  );
}
