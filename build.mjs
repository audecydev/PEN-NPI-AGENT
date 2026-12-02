// Builds one self-contained page per industry pack: dist/hydraulic-npi-agent.html, dist/pen-npi-agent.html
// Also writes dist/index.html, dist/<pack>.html, and dist/_headers for static hosting (e.g. Cloudflare Pages).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
const rd=p=>readFileSync(new URL(`./${p}`,import.meta.url),"utf8");
const strip=s=>s.replace(/^if\(typeof module!=="undefined"\)module\.exports=.*$/m,"");
const PACKS={hydraulic:{title:"Hydraulic NPI Agents",brand:"Hydraulic NPI Workbench"},pen:{title:"Pen NPI Agents",brand:"Pen NPI Workbench"}};
const BACKEND_URL=(process.env.BACKEND_URL||process.env.CF_PAGES_BACKEND_URL||"").trim().replace(/\/$/,"");
mkdirSync(new URL("./dist/",import.meta.url),{recursive:true});
const built=[];
for(const [id,meta] of Object.entries(PACKS)){
  const dir=`packs/${id}/`;if(!existsSync(new URL(`./${dir}ui.js`,import.meta.url)))continue;
  const has=f=>existsSync(new URL(`./${dir}${f}`,import.meta.url));
  const engine=strip(rd(dir+"engine.js"))+(has("data.js")?"":"");
  const head=(has("data.js")?strip(rd(dir+"data.js"))+"\n":"")+engine+(has("quickread.js")?"\n"+strip(rd(dir+"quickread.js")):"");
  const ui=rd(dir+"ui.js").replace("/*DESIGN*/",()=>strip(rd(dir+"design.js"))).replace("/*AGENT*/",()=>strip(rd(dir+"agents.js"))+"\n"+(has("cadparts.js")?strip(rd(dir+"cadparts.js")):"")+"\n"+rd("core/agentcore.js")+"\n"+(existsSync(new URL("./core/cad.js",import.meta.url))?rd("core/cad.js"):"")+"\n"+(has("dfx.js")?strip(rd(dir+"dfx.js"))+"\n"+rd("core/dfx.js"):""));
  const parts={ENGINE:head,SCEN:strip(rd(dir+"scenarios.js")),UI:ui};
  for(const [k,v] of Object.entries(parts))if(v.includes("</script"))throw new Error(`${id} ${k} contains a closing script tag`);
  let html=rd("core/shell.html").replaceAll("{{TITLE}}",meta.title).replaceAll("{{BRAND}}",meta.brand).replace(`/*API_BASE*/""`,()=>JSON.stringify(BACKEND_URL));
  for(const [k,v] of Object.entries(parts))html=html.replace(`/*${k}*/`,()=>v);
  writeFileSync(new URL(`./dist/${id}-npi-agent.html`,import.meta.url),html);
  writeFileSync(new URL(`./dist/${id}.html`,import.meta.url),html);
  built.push(id);
  console.log(`Built dist/${id}-npi-agent.html (${Math.round(html.length/1024)} KB)`)}
const indexHtml=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Audecy NPI Agents</title><style>body{font:16px/1.5 "Times New Roman",serif;max-width:640px;margin:10vh auto;padding:0 20px;color:#17150f}a{display:block;padding:14px 16px;border:1px solid #c9a84c;margin:10px 0;color:inherit;text-decoration:none}a:hover{background:#faf4e1}h1{font-weight:600}p{color:#5b564a}</style></head><body><h1>Audecy NPI Agents</h1><p>Choose an NPI workbench.</p>${built.map(id=>`<a href="/${id}">${id==="pen"?"Pen":"Hydraulic cylinder"} NPI agents</a>`).join("")}</body></html>`;
writeFileSync(new URL("./dist/index.html",import.meta.url),indexHtml);
writeFileSync(new URL("./dist/_headers",import.meta.url),"/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n");
if(BACKEND_URL)console.log(`Configured API_BASE=${BACKEND_URL}`);
