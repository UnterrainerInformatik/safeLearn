// Starts an instance with the exam module on a fresh database, logs the three
// demo accounts in, seeds, and then runs step files against the live sessions.
//
//   node driver.mjs shots.mjs            run one step file and exit
//   node driver.mjs --repl               keep running: every time `steps.mjs`
//                                        changes it is run; `touch stop` ends it
//
// Run with cwd = the repository root.
import fs from "node:fs";
import path from "node:path";
const here = import.meta.dirname;
const harness = await import(path.resolve(here, "../../../test/harness.js"));
const { schoolPeriods, seed, seedSeating, seedPhotos, seedThroughApi } = await import(path.join(here, "seed.mjs"));

const log = (...parts) => {
  const line = parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ");
  fs.appendFileSync(path.join(here, "run.log"), `${line}\n`);
  console.log(line);
};

const run = harness.useExamModule({ env: { SCHOOL_PERIODS: schoolPeriods } });
const base = `http://localhost:${process.env.SAFELEARN_TEST_EXAM_PORT || "8089"}`;
let ctx;
try {
  const teacher = await harness.sharedSession("teacher");
  const admin = await harness.sharedSession("admin");
  const student = await harness.sharedSession("student");
  log("logged in", teacher.username, admin.username, student.username);
  const seeded = seed({ databasePath: run.databasePath, teacher: teacher.username.toLowerCase(), student: student.username });
  const seats = seedSeating({ databasePath: run.databasePath, classId: seeded.classes.k4a, students: seeded.students });
  const photos = await seedPhotos({ databasePath: run.databasePath, students: seeded.students, by: teacher.username.toLowerCase() });
  log("seeded", { ...seeded, students: undefined, portrait: undefined }, "seating", seats, "photos", photos);
  ctx = { harness, base, run, teacher, admin, student, ids: seeded, here, log, out: path.join(here, "png") };
  const { api } = await import(path.join(here, "lib.mjs"));
  const viaApi = await seedThroughApi({ api: (method, route, body) => api(ctx, teacher, method, route, body), ids: seeded, students: seeded.students });
  seeded.tests.posOffline = viaApi.posOffline;
  seeded.sittings.posOffline = viaApi.posOfflineSitting;
  log("seeded through the API", viaApi);
  fs.writeFileSync(path.join(here, "ids.json"), JSON.stringify({ ...seeded, students: undefined, portrait: undefined }, null, 2));
  fs.mkdirSync(ctx.out, { recursive: true });

  const runFile = async (file) => {
    const module = await import(`${path.join(here, file)}?v=${Date.now()}`);
    await module.default(ctx);
  };
  if (process.argv[2] === "--repl") {
    const steps = path.join(here, "steps.mjs");
    let seen = 0;
    log("repl ready");
    while (!fs.existsSync(path.join(here, "stop"))) {
      const mtime = fs.existsSync(steps) ? fs.statSync(steps).mtimeMs : 0;
      if (mtime > seen) {
        seen = mtime;
        log("--- running steps.mjs");
        try {
          await runFile("steps.mjs");
          log("--- done");
        } catch (error) {
          log("--- failed:", String(error?.stack ?? error));
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  } else {
    for (const file of process.argv.slice(2)) await runFile(file);
  }
} catch (error) {
  log("FAILED", String(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await harness.shutdown().catch(() => {});
  process.exit(process.exitCode ?? 0);
}
