// The curriculum board beside the curriculum's pages and a lesson plan
// (class-curriculum): seeds three subjects over the grades, a study programme,
// competences and a lesson plan for WMC of 4AHIF once, then shoots the board,
// the subject's first page, its grade 4 and the lesson plan into
// png/<PLANNING_OUT>/.
//
//   PLANNING_OUT=board-before node AI/ui-review/shots/driver.mjs board-planning.mjs
//
// PLANNING_PAGES=curriculum,lesson-plan shoots only these, PLANNING_LIGHT=1
// only the light scheme, PLANNING_DESKTOP=1 only 1440 px.
import fs from "node:fs";
import path from "node:path";

const folder = "navigation-tests/(02) Second";
const page = (name) => `${folder}/${name}.md`;
const corpus = {
  basics: page("(01) Basics (PRES)"),
  queries: page("(02) Queries (PRES)"),
  queriesExe: page("(02) Queries (EXE)"),
  panache: page("(03) Panache (TECH)"),
  panacheExe: page("(03) Panache (EXE)"),
  panacheHw: page("(03) Panache (HW)"),
  graded: page("(04) Graded (PRES)"),
  gradedTest: page("(04) Graded (MTST)"),
  podman: page("(06) Podman - Containers, Compose and Podman Desktop (PRES)"),
  shop: page("(07) Shop (PROJ)"),
  notes: page("Notes (EXE)"),
};

async function seed(ctx) {
  const root = path.resolve(ctx.here, "../../..");
  const load = (file) => import(path.join(root, file));
  const { openDatabase } = await load("exam/db.js");
  const { scanFiles } = await load("obsidian.js");
  const { addBlock, addItems, createCurriculum } = await load("exam/curriculum.js");
  const { addCompetence, addLegalCompetence, setTick } = await load("exam/competences.js");
  const { setProgramme } = await load("exam/programmes.js");
  const { setBlockNeeds } = await load("exam/class-curriculum.js");
  const { updateCourse } = await load("exam/classes.js");
  const { setForecast } = await load("exam/forecast.js");
  await scanFiles("md/", path.join(root, "md"));
  const { db } = openDatabase(ctx.run.databasePath);
  try {
    const found = db.prepare("SELECT id FROM curriculum WHERE name = 'WMC'").get();
    if (found) return JSON.parse(fs.readFileSync(path.join(ctx.here, "board-ids.json"), "utf8"));
    const subject = (name, fullName, plan) => {
      const curriculum = createCurriculum(db, { name, fullName });
      const blocks = {};
      for (const [title, grade, semester, items = []] of plan) {
        const id = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((block) => block.title === title).id;
        if (items.length > 0) addItems(db, id, { items });
        blocks[title] = id;
      }
      return { id: curriculum.id, blocks };
    };
    const pg = (key) => ({ kind: "page", path: corpus[key] });
    const text = (value) => ({ kind: "text", text: value });
    const wmc = subject("WMC", "Web- und Mobile-Computing", [
      ["HTML and CSS", 3, 1],
      ["JavaScript", 3, 1],
      ["Angular basics", 3, 2],
      ["HTTP and REST", 4, 1, [pg("basics"), pg("queries"), pg("queriesExe"), text("Status codes quiz")]],
      ["Persistence", 4, 1, [pg("panache"), pg("panacheExe"), { kind: "divider" }, pg("panacheHw")]],
      ["Containers", 4, 1, [pg("podman"), pg("notes")]],
      ["Tests", 4, 2, [pg("graded"), pg("gradedTest")]],
      ["Kubernetes", 4, 2, [pg("shop"), text("Cluster on the school's machines")]],
      ["Security", 4, 2],
      ["Architecture", 5, 1],
      ["Queues", 5, 2],
    ]);
    const pose = subject("POSE", "Programmieren und Software Engineering", [
      ["Variables and loops", 1, 1],
      ["Methods", 1, 2],
      ["Classes", 2, 1],
      ["Collections", 2, 2],
      ["Java streams", 3, 1],
      ["JPA basics", 3, 2],
      ["Quarkus", 4, 1],
      ["Testing", 4, 2],
      ["Threads", 5, 1],
    ]);
    const dbi = subject("DBI", "Datenbanken und Informationssysteme", [
      ["Relational model", 2, 1],
      ["SQL", 2, 2],
      ["Normal forms", 3, 1],
      ["Transactions", 3, 2],
      ["NoSQL", 4, 1],
      ["Indexing", 4, 2],
    ]);
    const legal = (grade, semester, name) => addLegalCompetence(db, wmc.id, { grade, semester, name, sentence: `Die Schülerinnen und Schüler können ${name.toLowerCase()}.`, source: "Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021" });
    const distributed = legal(4, 1, "Verteilte Systeme entwickeln und testen");
    const data = legal(4, 1, "Daten dauerhaft speichern");
    const operate = legal(4, 2, "Anwendungen betreiben");
    const secure = legal(4, 2, "Anwendungen absichern");
    const competence = (legalId, name, ...paths) => {
      const id = addCompetence(db, wmc.id, { name, legalId });
      for (const each of paths) setTick(db, wmc.id, { path: each, competenceId: id, ticked: true });
      return id;
    };
    competence(distributed, "REST-Schnittstellen entwerfen", corpus.basics, corpus.queries);
    competence(distributed, "HTTP-Statuscodes richtig einsetzen", corpus.queriesExe);
    competence(data, "Entitäten mit Panache abbilden", corpus.panache, corpus.panacheExe);
    competence(data, "Abfragen formulieren", corpus.panacheHw);
    competence(operate, "Container bauen und starten", corpus.podman);
    competence(operate, "Einen Cluster betreiben", corpus.shop);
    competence(secure, "Zugriffe mit OIDC schützen");
    const programme = setProgramme(db, {
      name: "Informatik",
      code: "hif",
      source: "Anlage 1.10",
      subjects: [
        { curriculumId: pose.id, lessons: [5, 5, 5, 4, 4] },
        { curriculumId: dbi.id, lessons: [0, 3, 3, 2, 0] },
        { curriculumId: wmc.id, lessons: [0, 0, 3, 3, 3] },
      ],
    });
    setBlockNeeds(db, wmc.blocks.Persistence, [pose.blocks["JPA basics"]]);
    setBlockNeeds(db, wmc.blocks.Queues, [wmc.blocks.Architecture]);
    const course = ctx.ids.courses.wmc;
    updateCourse(db, course, { curriculumId: wmc.id });
    const entry = (key, note) => ({ path: corpus[key], ...(note ? { note } : {}) });
    const first = [
      [entry("basics")],
      [entry("basics", "from the status codes on")],
      [entry("queries")],
      [entry("queries"), { text: "Repetition" }],
      [entry("queriesExe")],
      [entry("queriesExe")],
      [{ text: "Status codes quiz" }],
      [entry("panache")],
      [entry("panache"), entry("panacheExe")],
      [entry("panacheExe")],
      [entry("panacheHw")],
      [],
      [entry("podman")],
      [entry("podman"), entry("notes")],
      [entry("notes")],
    ];
    const second = [[entry("graded")], [entry("graded")], [entry("gradedTest")], [entry("shop")], [entry("shop")], [{ text: "Cluster on the school's machines" }], [], []];
    const forecast = setForecast(db, { curriculumId: wmc.id, name: "WMC 4 – standard", grade: 4 }, { lessonsPerWeek: 3, firstSemester: first.map((entries) => ({ entries })), secondSemester: second.map((entries) => ({ entries })) });
    updateCourse(db, course, { forecastId: forecast.id });
    const ids = { wmc, pose, dbi, programme: programme.id ?? programme, forecast: forecast.id, course, klass: ctx.ids.classes.k4a };
    fs.writeFileSync(path.join(ctx.here, "board-ids.json"), JSON.stringify(ids, null, 2));
    return ids;
  } finally {
    db.close();
  }
}

export default async function boardPlanning(ctx) {
  const lib = await import(`./lib.mjs?v=${Date.now()}`);
  const { open, snap, desktop, mobile, sleep } = lib;
  const { admin, teacher, log } = ctx;
  const outName = process.env.PLANNING_OUT ?? "board-planning";
  ctx.out = path.join(ctx.here, "png", outName);
  fs.mkdirSync(ctx.out, { recursive: true });
  const ids = await seed(ctx);
  log("board planning seeded", ids);
  const keep = `?course=${ids.course}`;
  const wanted = process.env.PLANNING_PAGES?.split(",") ?? null;
  const routes = [
    ["board-class", admin, `/exam/classes/${ids.klass}/curriculum`],
    ["board-school", admin, `/exam/programmes/${ids.programme}`],
    ["subject", admin, `/exam/curricula/${ids.wmc.id}${keep}`],
    // A legal competence chosen: its group stands in the sheet with its fields.
    ["subject-legal", admin, `/exam/curricula/${ids.wmc.id}${keep}`, (page) => page.click(".sl-exam-subject-legal .sl-exam-subject-name")],
    ["subject-teacher", teacher, `/exam/curricula/${ids.wmc.id}${keep}`],
    ["curriculum", admin, `/exam/curricula/${ids.wmc.id}/grades/4${keep}`],
    // A brick's mark pressed: its boxes stand in the sheet.
    ["curriculum-item", admin, `/exam/curricula/${ids.wmc.id}/grades/4${keep}`, (page) => page.click(".sl-exam-tick-chip")],
    ["curriculum-teacher", teacher, `/exam/curricula/${ids.wmc.id}/grades/4${keep}`],
    ["lesson-plan", admin, `/exam/forecasts/${ids.forecast}${keep}`],
  ].filter(([name]) => !wanted || wanted.includes(name));
  const sizes = process.env.PLANNING_DESKTOP ? [["d", desktop]] : [["d", desktop], ["m", mobile]];
  for (const dark of process.env.PLANNING_LIGHT ? [false] : [false, true]) {
    for (const session of [admin, teacher]) await ctx.harness.setPreferences(session, dark ? { dm: 1 } : {}).catch(() => {});
    for (const [name, session, route, act] of routes) {
      for (const [prefix, viewport] of sizes) {
        const shot = `${prefix}-${name}${dark ? "-dark" : ""}`;
        try {
          await open(ctx, session, route, viewport);
          await session.page.evaluate(() => window.scrollTo(0, 0));
          if (act) {
            await act(session.page);
            await sleep(500);
          }
          await snap(ctx, session, shot, route);
        } catch (error) {
          log("FAILED", shot, String(error.message).slice(0, 200));
        }
      }
    }
  }
  for (const session of [admin, teacher]) await ctx.harness.setPreferences(session, {}).catch(() => {});
  await sleep(100);
  log("board planning shots in", ctx.out);
}
