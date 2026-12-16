// How long the teacher's main pages take: the document, and each call of the
// module's API the page makes while it mounts (Resource Timing).
import fs from "node:fs";
import path from "node:path";
export default async function timing(ctx) {
  const { sleep, desktop } = await import("./lib.mjs");
  const { ids, teacher } = ctx;
  const pages = [
    "/exam/", `/exam/classes/${ids.classes.k4a}`, `/exam/courses/${ids.courses.wmc}`, `/exam/courses/${ids.courses.wmc}/gradebook`,
    `/exam/courses/${ids.courses.wmc}/students/tobias.hofer`, "/exam/tests", `/exam/tests/${ids.tests.finished}`, `/exam/tests/${ids.tests.paper}`,
    `/exam/sittings/${ids.sittings.open}/live`, `/exam/sittings/${ids.sittings.open}/screen`, "/exam/pool", `/exam/pool/questions/${ids.questions.withImage}`,
    `/exam/classes/${ids.classes.k4a}/seating`, `/exam/projects/${ids.columns.project}`,
  ];
  const rows = [];
  await teacher.page.setViewport(desktop);
  for (const route of pages) {
    for (let round = 0; round < 2; round++) {
      await teacher.page.goto(`${ctx.base}${route}`, { waitUntil: "domcontentloaded" });
      await teacher.page.waitForFunction(() => getComputedStyle(document.body).display !== "none", { timeout: 15000 }).catch(() => {});
      await sleep(2500);
      const row = await teacher.page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0];
        const calls = performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/exam/api/")).map((entry) => ({ path: new URL(entry.name).pathname.replace("/exam/api", ""), start: Math.round(entry.startTime), ms: Math.round(entry.duration) }));
        const scripts = performance.getEntriesByType("resource").filter((entry) => entry.initiatorType === "script" || entry.name.endsWith(".js")).length;
        return { documentMs: Math.round(nav.responseEnd), domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd), lastApiEndMs: Math.max(0, ...calls.map((call) => call.start + call.ms)), apiCalls: calls.length, slowestApi: calls.sort((a, b) => b.ms - a.ms).slice(0, 3), scripts, domNodes: document.querySelectorAll("*").length };
      });
      if (round === 1) rows.push({ route, ...row });
    }
  }
  fs.writeFileSync(path.join(ctx.here, "timing.json"), JSON.stringify(rows, null, 2));
  for (const row of rows) ctx.log("timing", row);
}
