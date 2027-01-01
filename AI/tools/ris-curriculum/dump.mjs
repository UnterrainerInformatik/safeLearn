import fs from "node:fs";
const ids = process.argv.slice(2);
const tabs = await (await fetch("http://127.0.0.1:9333/json/list")).json();
const tab = tabs.find((t) => t.type === "page" && t.url.startsWith("https://htl.dev/"));
if (!tab) { console.log("NOT LOGGED IN", tabs.filter(t=>t.type==="page").map(t=>t.url.slice(0,80))); process.exit(2); }
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let seq = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); };
const evalIn = (expression) => new Promise((r) => { const id = ++seq; waiting.set(id, r); ws.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } })); });
for (const id of ids) {
  const d = await evalIn(`fetch("/exam/api/curricula/${id}",{headers:{accept:"application/json"}}).then(async r=>r.ok?(await r.json()).legalCompetences:{error:r.status})`);
  const v = d.result?.result?.value;
  if (!Array.isArray(v)) { console.log(id, "READ FAILED", JSON.stringify(v ?? d).slice(0, 200)); continue; }
  fs.writeFileSync(`cur_${id}.json`, JSON.stringify(v, null, 1));
  const per = {}; for (const g of v) per[g.grade] = (per[g.grade] ?? 0) + 1;
  console.log(id, v.length, JSON.stringify(per));
}
ws.close();
