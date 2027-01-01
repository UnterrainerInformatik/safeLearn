import fs from "node:fs";
let bad=0;
for (const id of process.argv.slice(2)) {
  const a=JSON.parse(fs.readFileSync(`cur_${id}.json`)), b=JSON.parse(fs.readFileSync(`exp2_${id}.json`)); const d=[];
  if (a.length!==b.length) d.push(`count ${a.length} vs ${b.length}`);
  b.forEach((e,i)=>{ const g=a[i]; if(!g) return; for (const k of Object.keys(e)) if (k!=="number" && JSON.stringify(g[k])!==JSON.stringify(e[k])) d.push(`#${i} ${k}: ${JSON.stringify(g[k]).slice(0,120)} vs ${JSON.stringify(e[k]).slice(0,120)}`); });
  console.log(id, a.length, d.length? "DIFFS\n "+d.join("\n "):"ok"); if(d.length) bad++;
}
process.exit(bad?1:0);
