/**
 * The photo import over MCP (`mcp-photo-import`, mcp-write-tools D9): the
 * tools as the endpoint calls them, and the one-time upload route on a real
 * HTTP server - only a teacher holding `student-images` may import, within
 * the own classes unless an admin, the token works once and only for 15
 * minutes, a photo that is no usable image fails alone, nothing is
 * stored before the confirmation, and no answer carries a name or an image.
 *
 * No Keycloak: the callers' roles come from their directory groups, the
 * directory is the check's own, and the store's clock is the check's.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import express from "express";

import { createClass, createYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { createPhotoImports, photoImportTtlMs, photoUploadHandler, uploadPath } from "../exam/photo-imports.js";
import { photoLimitBytes } from "../exam/photos.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { ToolRefusal } from "../middlewares/mcp/errors.js";
import { enterTeacher } from "./exam-fixtures.js";

function claims(username, ldap) {
  return { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.now() / 1000) + 300, preferred_username: username, name: username, ldap };
}
// Roles by directory group: no client config is read in these checks.
const photoAdmin = claims("tadmin", "CN=Admin,OU=Teachers,OU=Admin,OU=student-images,DC=example");
const otherPhotoAdmin = claims("tother", "CN=Other,OU=Teachers,OU=Admin,OU=student-images,DC=example");
const adminWithoutRole = claims("tplain", "CN=Plain,OU=Teachers,OU=Admin,DC=example");
const teacherWithRole = claims("tdent", "CN=Dent,OU=Teachers,OU=student-images,DC=example");
const teacherWithoutRole = claims("tnone", "CN=None,OU=Teachers,DC=example");

/** A JPEG's header as far as the check reads it, `padding` bytes larger. */
function jpeg(width, height, padding = 0) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.alloc(padding), Buffer.from([0xff, 0xd9])]);
}
const dataUrl = (bytes) => `data:image/jpeg;base64,${bytes.toString("base64")}`;

const person = (username, firstName, lastName, className) => ({ username, firstName, lastName, roles: { [className]: true, student: true } });
const people = [
  person("amaier", "Anna", "Maier", "4ahif"),
  person("bhuber", "Ben", "Huber", "4ahif"),
  person("lgruber1", "Lena", "Gruber", "4ahif"),
  person("lgruber2", "Lena", "Gruber", "4ahif"),
  person("cwolf", "Cara", "Wolf", "4bhif"),
  person("dberg", "Dora", "Berg", "5ahif"),
];

/** An export of three classes: four matched, two ambiguous, one unmatched, one too large. */
function exportFile() {
  const student = (klass, familyName, givenName, image = dataUrl(jpeg(134, 200))) => ({ class: klass, familyName, givenName, sourceId: "1", image });
  return {
    format: "safelearn-student-photos",
    version: 1,
    source: "webuntis",
    exportedAt: "2026-12-08T08:00:00.000Z",
    students: [
      student("4AHIF", "Maier", "Anna"),
      student("4AHIF", "Huber", "Ben"),
      student("4AHIF", "Gruber", "Lena"),
      student("4AHIF", "Gruber", "Lena"),
      student("4BHIF", "Wolf", "Cara"),
      student("4BHIF", "Nobody", "Known"),
      student("5AHIF", "Berg", "Dora"),
      student("5AHIF", "Large", "Too", dataUrl(jpeg(134, 200, photoLimitBytes))),
    ],
  };
}

describe("the photo import over MCP", () => {
  let dir;
  let db;
  let clock;
  let store;
  let tools;
  let server;
  let origin;
  let ownClass;

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-photos-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    // `tdent` is entered in 4ahif, whose roster holds its four students; 4bhif and 5ahif are nobody's.
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    ownClass = createClass(db, year.id, { name: "4ahif", students: ["amaier", "bhuber", "lgruber1", "lgruber2"].map((username) => ({ username })) });
    enterTeacher(db, ownClass.id, "tdent");
    clock = { now: Date.parse("2026-12-08T08:00:00Z") };
    store = createPhotoImports({ now: () => clock.now });
    const directory = () => ({ people, state: "ready" });
    tools = examTools(db, { directory, photoImports: store });
    const app = express();
    app.post("/exam/api/photo-imports/:token", photoUploadHandler({ db, store, directory }));
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    origin = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => {
    server.close();
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  beforeEach(() => {
    db.exec("DELETE FROM student_photo");
  });

  const call = (name, args = {}, who = photoAdmin) =>
    tools.find((tool) => tool.name === name).handler(args, { req: (views) => mcpRequestFor(who, views), claims: who, instanceUrl: origin });

  async function refusal(promise) {
    try {
      await promise;
    } catch (error) {
      assert.ok(error instanceof ToolRefusal, `a ToolRefusal, not ${error}`);
      return error;
    }
    assert.fail("the call was not refused");
  }

  const upload = async (url, body = exportFile()) => {
    const answer = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
    return { status: answer.status, text: await answer.text() };
  };

  /** Fails when `text` names a student of the export or holds image data. */
  function assertNoPersonalData(text, what) {
    for (const name of ["Maier", "Huber", "Gruber", "Wolf", "Nobody", "Berg", "Anna", "Lena", "Cara", "Dora"]) {
      assert.ok(!text.includes(name), `${what} names ${name}`);
    }
    assert.ok(!/base64|data:image|\/9j\//.test(text), `${what} holds image data`);
  }

  test("is refused to an admin and to a teacher without student-images", async () => {
    for (const who of [adminWithoutRole, teacherWithoutRole]) {
      for (const [name, args] of [["begin_photo_import", {}], ["get_photo_import", { importId: 1 }], ["confirm_photo_import", { importId: 1 }], ["discard_photo_import", { importId: 1 }]]) {
        assert.equal((await refusal(call(name, args, who))).status, 403, `${who.preferred_username}: ${name}`);
      }
    }
  });

  test("uploads straight to a one-time URL and reports counts per class and ambiguous usernames only", async () => {
    const started = await call("begin_photo_import");
    assert.ok(started.uploadUrl.startsWith(`${origin}/exam/api/photo-imports/`));
    assert.equal(started.validMinutes, 15);
    assert.equal((await call("get_photo_import", { importId: started.importId })).state, "waiting");

    const uploaded = await upload(started.uploadUrl);
    assert.equal(uploaded.status, 200, uploaded.text);
    assertNoPersonalData(uploaded.text, "the upload's answer");
    const report = await call("get_photo_import", { importId: started.importId });
    assertNoPersonalData(JSON.stringify(report), "get_photo_import");
    assert.deepEqual(report.classes, {
      "4AHIF": { matched: 2, ambiguous: 2, unmatched: 0, failed: 0, replacing: 0 },
      "4BHIF": { matched: 1, ambiguous: 0, unmatched: 1, failed: 0, replacing: 0 },
      "5AHIF": { matched: 1, ambiguous: 0, unmatched: 0, failed: 1, replacing: 0 },
    });
    assert.deepEqual(report.ambiguous.map(({ class: klass, candidates }) => [klass, candidates]), [
      ["4AHIF", ["lgruber1", "lgruber2"]],
      ["4AHIF", ["lgruber1", "lgruber2"]],
    ]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM student_photo").get().n, 0, "nothing is stored before the confirmation");

    assert.equal((await upload(started.uploadUrl)).status, 404, "the token works once");
    assert.equal((await refusal(call("get_photo_import", { importId: started.importId }, otherPhotoAdmin))).status, 404, "another admin's import is not there");

    const [first, second] = report.ambiguous;
    const confirmed = await call("confirm_photo_import", { importId: started.importId, choices: [{ key: first.key, username: "lgruber1" }] });
    assertNoPersonalData(JSON.stringify(confirmed), "confirm_photo_import");
    assert.deepEqual(confirmed, { stored: 5, skipped: 1, unmatched: 1, failed: 1 });
    assert.deepEqual(
      db.prepare("SELECT username FROM student_photo ORDER BY username").all().map((row) => row.username),
      ["amaier", "bhuber", "cwolf", "dberg", "lgruber1"],
      "exactly the matches plus the choice"
    );
    assert.equal((await refusal(call("confirm_photo_import", { importId: started.importId }))).status, 404, "a second confirmation");
    assert.ok(second.key, "the other ambiguous photo was skipped");
  });

  test("A teacher without admin imports the own class; another class in the export is unmatched", async () => {
    const started = await call("begin_photo_import", {}, teacherWithRole);
    const uploaded = await upload(started.uploadUrl);
    assert.equal(uploaded.status, 200, uploaded.text);
    assert.ok(!/cwolf|dberg/.test(uploaded.text), "the upload's answer names nobody of another class");
    const report = await call("get_photo_import", { importId: started.importId }, teacherWithRole);
    assert.deepEqual(report.classes, {
      "4AHIF": { matched: 2, ambiguous: 2, unmatched: 0, failed: 0, replacing: 0 },
      "4BHIF": { matched: 0, ambiguous: 0, unmatched: 2, failed: 0, replacing: 0 },
      "5AHIF": { matched: 0, ambiguous: 0, unmatched: 1, failed: 1, replacing: 0 },
    });
    assert.ok(!/cwolf|dberg/.test(JSON.stringify(report)), "no candidate outside the teacher's classes is named");
    assert.equal((await refusal(call("confirm_photo_import", { importId: started.importId, choices: [{ key: report.ambiguous[0].key, username: "cwolf" }] }, teacherWithRole))).status, 400, "a choice outside is no candidate");
    const confirmed = await call("confirm_photo_import", { importId: started.importId, choices: [{ key: report.ambiguous[0].key, username: "lgruber2" }] }, teacherWithRole);
    assert.deepEqual(confirmed, { stored: 3, skipped: 1, unmatched: 3, failed: 1 });
    assert.deepEqual(
      db.prepare("SELECT username, imported_by FROM student_photo ORDER BY username").all().map((row) => [row.username, row.imported_by]),
      [["amaier", "tdent"], ["bhuber", "tdent"], ["lgruber2", "tdent"]],
      "the photos of the own class only"
    );
  });

  test("Taken out of the class before confirming: refused, nothing stored", async () => {
    const started = await call("begin_photo_import", {}, teacherWithRole);
    await upload(started.uploadUrl);
    db.prepare("DELETE FROM class_teacher WHERE class_id = ? AND username = 'tdent'").run(ownClass.id);
    try {
      assert.equal((await refusal(call("confirm_photo_import", { importId: started.importId }, teacherWithRole))).status, 403);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM student_photo").get().n, 0, "no photo is stored");
      assert.equal((await call("get_photo_import", { importId: started.importId }, teacherWithRole)).state, "uploaded", "the import is left to expire");

      // Started while entered in no class: the upload matches nobody.
      const empty = await call("begin_photo_import", {}, teacherWithRole);
      await upload(empty.uploadUrl);
      const report = await call("get_photo_import", { importId: empty.importId }, teacherWithRole);
      assert.equal(Object.values(report.classes).reduce((sum, counts) => sum + counts.matched + counts.ambiguous, 0), 0);
      assert.deepEqual(await call("confirm_photo_import", { importId: empty.importId }, teacherWithRole), { stored: 0, skipped: 0, unmatched: 7, failed: 1 });
    } finally {
      enterTeacher(db, ownClass.id, "tdent");
    }
  });

  test("counts a photo that replaces a stored one, and refuses a choice that is no candidate", async () => {
    const first = await call("begin_photo_import");
    await upload(first.uploadUrl);
    await call("confirm_photo_import", { importId: first.importId });
    const again = await call("begin_photo_import");
    await upload(again.uploadUrl);
    const report = await call("get_photo_import", { importId: again.importId });
    assert.equal(report.classes["4AHIF"].replacing, 2);
    assert.equal((await refusal(call("confirm_photo_import", { importId: again.importId, choices: [{ key: report.ambiguous[0].key, username: "amaier" }] }))).status, 400);
    assert.equal((await call("get_photo_import", { importId: again.importId })).state, "uploaded", "a refused confirmation keeps the import");
  });

  test("discarding stores nothing; an expired token or import is gone", async () => {
    const discarded = await call("begin_photo_import");
    await upload(discarded.uploadUrl);
    assert.deepEqual(await call("discard_photo_import", { importId: discarded.importId }), { importId: discarded.importId, discarded: true });
    assert.equal((await refusal(call("get_photo_import", { importId: discarded.importId }))).status, 404);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM student_photo").get().n, 0);

    const late = await call("begin_photo_import");
    clock.now += photoImportTtlMs + 1;
    assert.equal((await upload(late.uploadUrl)).status, 404, "an upload after the 15 minutes");
    assert.equal((await refusal(call("get_photo_import", { importId: late.importId }))).status, 404);
    store.sweep();
    assert.equal(store.size, 0, "nothing is held");
  });

  test("refuses a file that is no export, and an unknown token", async () => {
    const started = await call("begin_photo_import");
    const wrong = await upload(started.uploadUrl, { format: "something-else", students: [] });
    assert.equal(wrong.status, 400);
    assert.equal((await upload(started.uploadUrl, "{not json")).status, 400);
    assert.equal((await call("get_photo_import", { importId: started.importId })).state, "waiting", "a malformed file uses no token");
    assert.equal((await upload(`${origin}${uploadPath("not-a-token")}`)).status, 404);
  });
});
