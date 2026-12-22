// The three planning pages (planning-bricks): seeds a curriculum, a lesson plan
// and a lesson log for WMC of 4AHIF once, then shoots the curriculum, the lesson
// plan with the course in the bar, the lesson log and the students' lesson log,
// at 1440 and 390 px, light and dark, into png/<PLANNING_OUT>/. It also writes
// each page's rendered DOM as a static HTML file with the real CSS, so the same
// page can be measured in Firefox without a login (measure-planning.mjs).
//
//   PLANNING_OUT=planning-before node AI/ui-review/shots/driver.mjs planning.mjs
//
// PLANNING_PAGES=lesson-log,curriculum shoots only these pages (`none`: only
// seeds), PLANNING_LIGHT=1 only light mode: a quick look while working.
import fs from "node:fs";
import path from "node:path";

const folder = "navigation-tests/(02) Second";
const page = (name) => `${folder}/${name}.md`;

export default async function planning(ctx) {
  const lib = await import(`./lib.mjs?v=${Date.now()}`);
  const { api, open, snap, desktop, mobile, sleep } = lib;
  const { teacher, student, ids, log } = ctx;
  const outName = process.env.PLANNING_OUT ?? "planning";
  ctx.out = path.join(ctx.here, "png", outName);
  fs.mkdirSync(ctx.out, { recursive: true });
  const call = async (method, route, body) => {
    const answer = await api(ctx, teacher, method, `/exam/api${route}`, body);
    if (answer.status >= 300) throw new Error(`${method} ${route}: ${answer.status} ${JSON.stringify(answer.json).slice(0, 200)}`);
    return answer.json;
  };
  const course = ids.courses.wmc;

  // ------------------------------------------------------------- seeding, once
  let curriculum = (await call("GET", "/curricula")).curricula.find((each) => each.name === "WMC 4");
  if (!curriculum) {
    curriculum = await call("POST", "/curricula", { name: "WMC 4" });
    const blocks = [
      [1, "HTTP and REST", [{ kind: "page", path: page("(01) Basics (PRES)") }, { kind: "page", path: page("(02) Queries (PRES)") }, { kind: "page", path: page("(02) Queries (EXE)") }, { kind: "text", text: "Status codes quiz" }]],
      [1, "Persistence", [{ kind: "page", path: page("(03) Panache (TECH)") }, { kind: "page", path: page("(03) Panache (EXE)") }, { kind: "divider" }, { kind: "page", path: page("(03) Panache (HW)") }]],
      [1, "Containers", [{ kind: "page", path: page("(06) Podman - Containers, Compose and Podman Desktop (PRES)") }, { kind: "page", path: page("Notes (EXE)") }]],
      [2, "Tests", [{ kind: "page", path: page("(04) Graded (PRES)") }, { kind: "page", path: page("(04) Graded (MTST)") }]],
      [2, "Security", []],
    ];
    let answer = null;
    for (const [semester, title] of blocks) answer = await call("POST", `/curricula/${curriculum.id}/blocks`, { semester, title });
    for (const [index, [, , items]] of blocks.entries()) if (items.length > 0) answer = await call("POST", `/curriculum-blocks/${answer.blocks[index].id}/items`, { items });
    const itemIds = answer.blocks.flatMap((block) => block.items.filter((item) => item.kind !== "divider").map((item) => item.id));
    await call("PUT", `/courses/${course}`, { curriculumId: curriculum.id });

    // The lesson plan: 3 lessons a week, 30 lessons in the first semester, 6 in the second.
    const forecast = await call("POST", `/curricula/${curriculum.id}/forecasts`, { name: "WMC 4 – standard" });
    await call("PUT", `/forecasts/${forecast.id}`, { perWeek: 3 });
    for (const [semester, count] of [[1, 30], [2, 6]]) {
      for (let n = 0; n < count; n += 1) {
        const { lessonId } = await call("POST", `/forecasts/${forecast.id}/lessons`, { semester });
        const item = itemIds[n % itemIds.length];
        await call("POST", `/forecast-lessons/${lessonId}/entries`, { itemId: item });
        if (n % 4 === 1) await call("POST", `/forecast-lessons/${lessonId}/entries`, { text: "Repetition" });
      }
    }
    await call("PUT", `/courses/${course}`, { forecastId: forecast.id });

    // The lesson log: entries in the lessons up to this week, some held (all of a lesson, or its first entry only), one note each week.
    const plan = await call("GET", `/courses/${course}/plan`);
    const lessons = plan.weeks.flatMap((week) => week.lessons.filter((lesson) => lesson && !lesson.cancelled));
    const upTo = lessons.filter((lesson) => lesson.date <= plan.today);
    let reached = null;
    for (const [index, lesson] of upTo.entries()) {
      const item = itemIds[index % itemIds.length];
      const entry = await call("POST", `/courses/${course}/plan/entries`, { date: lesson.date, period: lesson.period, itemId: item });
      if (index % 3 === 0) await call("POST", `/courses/${course}/plan/entries`, { date: lesson.date, period: lesson.period, text: "Exercise in pairs" });
      if (lesson.date >= plan.today) continue;
      if (index % 4 === 0) await call("PUT", `/courses/${course}/plan/held`, { date: lesson.date, period: lesson.period, held: true });
      else if (index % 4 === 2) await call("PUT", `/courses/${course}/plan/entries/${entry.id}/held`, { held: true });
      reached = entry;
    }
    // One "Reached up to" pair (held-entries): the last past lesson's entry up to Chapter 4, its continuation from there.
    if (reached) await call("POST", `/courses/${course}/plan/entries/${reached.id}/continue`, { text: "Chapter 4" });
    // And what is planned ahead: every lesson of the next three teaching weeks, so the future shows filled, at least one week whole.
    const ahead = lessons.filter((lesson) => lesson.date > plan.today);
    const weeks = [...new Set(ahead.map((lesson) => plan.weeks.find((week) => week.lessons.includes(lesson)).monday))].slice(0, 3);
    const planned = ahead.filter((lesson) => weeks.includes(plan.weeks.find((week) => week.lessons.includes(lesson)).monday));
    for (const [index, lesson] of planned.entries()) {
      await call("POST", `/courses/${course}/plan/entries`, { date: lesson.date, period: lesson.period, itemId: itemIds[(upTo.length + index) % itemIds.length] });
      if (index % 2 === 1) await call("POST", `/courses/${course}/plan/entries`, { date: lesson.date, period: lesson.period, text: "Exercise in pairs" });
    }
    log("planning seeded", { curriculum: curriculum.id, forecast: forecast.id, lessons: upTo.length, ahead: planned.length });
  }
  const chosen = await call("GET", `/courses/${course}`);
  const forecastId = chosen.forecast?.id;

  // ------------------------------------------------------------- the shots
  const routes = [
    ["curriculum", teacher, `/exam/curricula/${curriculum.id}?course=${course}`],
    ["lesson-plan", teacher, `/exam/forecasts/${forecastId}?course=${course}`],
    ["lesson-log", teacher, `/exam/courses/${course}/plan`],
    ["lesson-log-student", student, `/exam/my/courses/${course}/plan`],
  ].filter(([name]) => !process.env.PLANNING_PAGES || process.env.PLANNING_PAGES.split(",").includes(name));
  const css = ["main.css"].map((file) => `<link rel="stylesheet" href="file://${path.resolve(ctx.here, "../../../css", file)}">`).join("");
  for (const dark of process.env.PLANNING_LIGHT ? [false] : [false, true]) {
    for (const [, session] of routes) await ctx.harness.setPreferences(session, dark ? { dm: 1 } : {}).catch(() => {});
    for (const [name, session, route] of routes) {
      for (const [prefix, viewport] of [["d", desktop], ["m", mobile]]) {
        const shot = `${prefix}-${name}${dark ? "-dark" : ""}`;
        try {
          await open(ctx, session, route, viewport);
          // The lesson log scrolls its current week into view; the picture starts at the top of the page.
          await session.page.evaluate(() => window.scrollTo(0, 0));
          await snap(ctx, session, shot, route);
          if (prefix === "d") {
            const dom = await session.page.evaluate(() => {
              const content = document.querySelector("#markdown-content");
              return { html: content.outerHTML, bodyClass: document.body.className, htmlClass: document.documentElement.className };
            });
            fs.writeFileSync(path.join(ctx.out, `${shot}.html`), `<!DOCTYPE html><html class="${dom.htmlClass}"><head><meta charset="utf-8">${css}</head><body class="${dom.bodyClass}">${dom.html}</body></html>`);
          }
        } catch (error) {
          log("FAILED", shot, String(error.message).slice(0, 200));
        }
      }
    }
  }
  for (const [, session] of routes) await ctx.harness.setPreferences(session, {}).catch(() => {});
  await sleep(100);
  log("planning shots in", ctx.out);
}
