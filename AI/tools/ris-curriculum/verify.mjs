import fs from "node:fs";
const W = "/tmp/claude-1000/s/393573319692/scratchpad/work/";
const files = process.env.FILES ? JSON.parse(process.env.FILES) : { 11: "out_CABS", 3: "out_POSE", 12: "out_DBI", 13: "out_NSCS", 1: "out_WMC", 14: "out_DSAI", 15: "out_BWM", 16: "out_SYP", 17: "out_SOPK", 5: "out_D", 6: "out_E", 7: "out_GGP", 10: "out_NW", 9: "out_AMall_fixed" };
const tabs = await (await fetch("http://127.0.0.1:9333/json/list")).json();
const tab = tabs.find((t) => t.type === "page" && t.url.startsWith("https://htl.dev/"));
if (!tab) { console.log("NOT LOGGED IN: no htl.dev page"); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let seq = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); };
const evalIn = (expression) => new Promise((r) => { const id = ++seq; waiting.set(id, r); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
const page = { evaluate: async (_f, id) => { const d = await evalIn(`fetch("/exam/api/curricula/${id}",{headers:{accept:"application/json"}}).then(async r=>r.ok?(await r.json()).legalCompetences:{error:r.status})`); return d.result?.result?.value ?? { error: JSON.stringify(d).slice(0, 200) }; } };
let total = 0, bad = 0;
for (const [id, f] of Object.entries(files)) {
  const exp = JSON.parse(fs.readFileSync(W + f + ".json", "utf8"));
  const got = await page.evaluate(async (id) => { const r = await fetch(`/exam/api/curricula/${id}`, { headers: { accept: "application/json" } }); return r.ok ? (await r.json()).legalCompetences : { error: r.status }; }, id);
  if (!Array.isArray(got)) { console.log(id, f, "READ FAILED", JSON.stringify(got)); bad++; continue; }
  const per = {}; for (const g of got) per[g.grade] = (per[g.grade] ?? 0) + 1;
  const diffs = [];
  if (got.length !== exp.length) diffs.push(`count ${got.length} != ${exp.length}`);
  exp.forEach((e, i) => {
    const g = got[i]; if (!g) return;
    if (e.id) { if (g.id !== e.id || g.name !== e.name) diffs.push(`#${i} kept entry differs: ${g.id} ${g.name}`); return; }
    for (const k of ["name", "description", "subjectMatter", "source", "grade", "semester"]) if ((k === "semester" ? ({ 1: "first", 2: "second", null: "year" })[g[k]] : g[k]) !== e[k]) {
      let p = 0; const a = String(g[k]), b = String(e[k]); while (p < a.length && a[p] === b[p]) p++;
      diffs.push(`#${i} ${g.number} ${k}: stored "…${a.slice(Math.max(0, p - 25), p + 40)}" vs expected "…${b.slice(Math.max(0, p - 25), p + 40)}"`);
    }
  });
  total += got.length; if (diffs.length) bad++;
  console.log(id, f.replace("out_", ""), got.length, JSON.stringify(per), diffs.length ? "DIFFS:\n  " + diffs.join("\n  ") : "ok");
}
console.log("total", total, "curricula with diffs", bad);
ws.close();
