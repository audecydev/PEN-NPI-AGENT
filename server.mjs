// Audecy NPI agents: self hosted server.
//
// Serves the hydraulic and pen pages, relays every agent's model call to the Anthropic API
// (the key stays here and never reaches a browser), serves the CAD libraries locally,
// keeps the release archive on disk so the whole team shares it, and writes STEP files
// through CadQuery when it is installed.
//
//   cp .env.example .env      # put your ANTHROPIC_API_KEY in it
//   npm install               # CAD libraries for the 3D view
//   npm start                 # http://localhost:8080
//
// Settings (environment or .env):
//   ANTHROPIC_API_KEY   required for the agents
//   ANTHROPIC_MODEL     default claude-sonnet-5-5
//   ANTHROPIC_BASE_URL  default https://api.anthropic.com
//   PORT                default 8080
//   ACCESS_TOKEN        if set, open the page once as /?token=VALUE; a cookie keeps it after that
//   DATA_DIR            where release archives are kept, default ./data
//   MAX_CONCURRENT      model calls in flight at once, default 6
//   PYTHON              interpreter with CadQuery for STEP export, default python3
// Node 18 or later.
import http from "node:http";
import {readFileSync,existsSync,mkdirSync,writeFileSync,renameSync} from "node:fs";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import path from "node:path";

const ROOT=path.dirname(fileURLToPath(import.meta.url));
// .env: KEY=VALUE lines, # comments; real environment variables win
try{for(const line of readFileSync(path.join(ROOT,".env"),"utf8").split(/\r?\n/)){const m=line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);if(m&&!line.trim().startsWith("#")&&process.env[m[1]]===undefined)process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,"$2")}}catch(e){}

const PORT=Number(process.env.PORT||8080);
const KEY=process.env.ANTHROPIC_API_KEY||"";
const MODEL=process.env.ANTHROPIC_MODEL||"claude-sonnet-5-5";
const BASE=(process.env.ANTHROPIC_BASE_URL||"https://api.anthropic.com").replace(/\/$/,"");
const TOKEN=process.env.ACCESS_TOKEN||"";
const CORS=process.env.CORS_ORIGIN||"*";
const DATA=path.resolve(ROOT,process.env.DATA_DIR||"data");
const MAXC=Number(process.env.MAX_CONCURRENT||6);
const PY=process.env.PYTHON||"python3",STEP_TOOL=path.join(ROOT,"tools","step.py");
const PACKS=["hydraulic","pen"];
const PAGES={};for(const id of PACKS){try{PAGES[id]=readFileSync(path.join(ROOT,"dist",`${id}-npi-agent.html`))}catch(e){}}
if(!Object.keys(PAGES).length)console.warn("No pages in dist/. Run: npm run build");
// CAD libraries from node_modules, so the 3D view works without a CDN
const VENDOR={"jscad-modeling.min.js":"node_modules/@jscad/modeling/dist/jscad-modeling.min.js","three.min.js":"node_modules/three/build/three.min.js"};
const vendorFile={};for(const [k,v] of Object.entries(VENDOR)){try{vendorFile[k]=readFileSync(path.join(ROOT,v))}catch(e){}}
if(Object.keys(vendorFile).length<2)console.warn("CAD libraries not found locally (run npm install). The 3D view will load them from jsDelivr.");

const corsHeaders=req=>{const origin=req&&req.headers&&req.headers.origin;const list=CORS.split(",").map(s=>s.trim()).filter(Boolean);
  let allow="";if(list.includes("*"))allow="*";else if(origin&&list.includes(origin))allow=origin;
  const h={"access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"content-type, authorization, x-access-token","access-control-expose-headers":"retry-after","access-control-max-age":"86400"};
  if(allow){h["access-control-allow-origin"]=allow;if(allow!=="*")h.vary="Origin"}return h};
const send=(res,code,body,type="application/json",extra={},req=null)=>{res.writeHead(code,{"content-type":type,"cache-control":"no-store","x-content-type-options":"nosniff",...(req?corsHeaders(req):{}),...extra});res.end(typeof body==="string"||Buffer.isBuffer(body)?body:JSON.stringify(body))};
const authed=req=>{if(!TOKEN)return true;const c=req.headers.cookie||"";if(c.split(/;\s*/).includes(`npi_token=${TOKEN}`))return true;
  const auth=req.headers.authorization||"";if(auth===`Bearer ${TOKEN}`)return true;
  return req.headers["x-access-token"]===TOKEN};
const readBody=async(req,limit)=>{let raw="";for await(const c of req){raw+=c;if(raw.length>limit)throw 413}return raw};

let inflight=0,stepOK=false,stepBusy=0,keyState={checked:false,ok:false,message:"not checked"};
spawn(PY,["-c","import cadquery"]).on("exit",code=>{stepOK=code===0;console.log(stepOK?"CadQuery found: STEP export on.":"CadQuery not found: STEP export off (pip install cadquery).")}).on("error",()=>{});

// one small call at start, so a wrong key or model name shows up in the log and on the page
async function checkKey(){if(!KEY){keyState={checked:true,ok:false,message:"ANTHROPIC_API_KEY is not set"};return}
  try{const r=await fetch(`${BASE}/v1/messages`,{method:"POST",headers:{"content-type":"application/json","x-api-key":KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model:MODEL,max_tokens:8,messages:[{role:"user",content:"Reply with ok"}]})});
    const j=await r.json().catch(()=>({}));keyState={checked:true,ok:r.ok,message:r.ok?"ok":(j.error&&j.error.message)||`HTTP ${r.status}`}}
  catch(e){keyState={checked:true,ok:false,message:"Could not reach "+BASE}}
  console.log(keyState.ok?`Model ${MODEL} answered: agents are live.`:`Agent check failed: ${keyState.message}`)}

// release archive: one JSON file per pack, written atomically
const relFile=p=>path.join(DATA,`releases-${p}.json`);
const readRel=p=>{try{const l=JSON.parse(readFileSync(relFile(p),"utf8"));return Array.isArray(l)?l:[]}catch(e){return[]}};
const writeRel=(p,l)=>{mkdirSync(DATA,{recursive:true});const tmp=relFile(p)+".tmp";writeFileSync(tmp,JSON.stringify(l,null,1));renameSync(tmp,relFile(p))};

http.createServer(async(req,res)=>{
  const url=new URL(req.url,"http://x");
  const page=url.pathname.replace(/^\/|\/$/g,"").replace(/-npi-agent\.html$/,"");
  const reply=(code,body,type,extra)=>send(res,code,body,type,extra,req);
  try{
  if(req.method==="OPTIONS"){res.writeHead(204,corsHeaders(req));return res.end()}
  if(req.method==="GET"&&(page===""||page==="index.html"||PAGES[page])){
    if(TOKEN&&url.searchParams.get("token")===TOKEN){res.writeHead(302,{"set-cookie":`npi_token=${TOKEN}; HttpOnly; SameSite=Strict; Path=/`,location:url.pathname});return res.end()}
    if(!authed(req))return reply(401,"Open this page with ?token=... once.","text/plain");
    return reply(200,PAGES[page]||INDEX(),"text/html; charset=utf-8")}
  if(req.method==="GET"&&url.pathname.startsWith("/vendor/")){const f=vendorFile[url.pathname.slice(8)];return f?reply(200,f,"text/javascript",{"cache-control":"public, max-age=86400"}):reply(404,"Not found","text/plain")}
  if(req.method==="GET"&&url.pathname==="/api/health")return reply(200,{ok:!!KEY&&keyState.ok!==false,keyChecked:keyState.checked,keyMessage:keyState.message,model:MODEL,step:stepOK,vendor:Object.keys(vendorFile).length===2,releases:true,authRequired:!!TOKEN});
  if(!authed(req))return reply(401,{error:{message:"Not signed in"}});
  const rel=url.pathname.match(/^\/api\/releases\/([a-z]+)$/);
  if(rel&&PACKS.includes(rel[1])){
    if(req.method==="GET")return reply(200,readRel(rel[1]));
    if(req.method==="POST"){let rec;try{rec=JSON.parse(await readBody(req,2e5))}catch(e){return reply(400,{error:"Bad record"})}
      if(!rec||typeof rec!=="object"||!/^[A-Z0-9-]{3,40}$/.test(String(rec.id||"")))return reply(400,{error:"Record needs an id"});
      const l=readRel(rel[1]).filter(x=>x.id!==rec.id);l.push({...rec,savedAt:new Date().toISOString()});if(l.length>5000)l.splice(0,l.length-5000);writeRel(rel[1],l);return reply(200,l)}}
  if(req.method==="POST"&&url.pathname==="/api/messages"){
    if(!KEY)return reply(503,{error:{message:"ANTHROPIC_API_KEY is not set on the server"}});
    if(inflight>=MAXC)return reply(429,{error:{message:"Too many agent calls at once"}},"application/json",{"retry-after":"3"});
    let body;try{body=JSON.parse(await readBody(req,3e6))}catch(e){return reply(e===413?413:400,{error:{message:e===413?"Request too large":"Bad JSON"}})}
    // only what the page needs passes through; the model and the limits are fixed here
    const out={model:MODEL,max_tokens:Math.min(Number(body.max_tokens)||4096,8192),messages:body.messages};
    if(typeof body.system==="string")out.system=body.system.slice(0,60000);
    else if(Array.isArray(body.system))out.system=body.system.filter(b=>b&&b.type==="text").slice(0,4).map(b=>({type:"text",text:String(b.text).slice(0,60000),...(b.cache_control?{cache_control:{type:"ephemeral"}}:{})}));
    if(Array.isArray(body.tools)&&body.tools.length)out.tools=body.tools.slice(0,40);
    inflight++;const t0=Date.now();
    try{const r=await fetch(`${BASE}/v1/messages`,{method:"POST",headers:{"content-type":"application/json","x-api-key":KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify(out)});
      const text=await r.text();const ra=r.headers.get("retry-after");reply(r.status,text,"application/json",ra?{"retry-after":ra}:{});
      if(!r.ok)console.warn(`model call ${r.status} after ${Date.now()-t0} ms: ${text.slice(0,200)}`)}
    catch(e){reply(502,{error:{message:"Could not reach the Anthropic API"}})}
    finally{inflight--}
    return}
  if(req.method==="POST"&&url.pathname==="/api/step"){
    if(!stepOK)return reply(503,{error:"CadQuery is not installed on the server"});
    if(stepBusy>=2)return reply(429,{error:"STEP export busy, try again"});
    let raw;try{raw=await readBody(req,4e6);const b=JSON.parse(raw);if(!Array.isArray(b.parts)||!b.parts.length||b.parts.length>40)throw 0}catch(e){return reply(400,{error:"Bad CAD request"})}
    stepBusy++;const p=spawn(PY,[STEP_TOOL]);let out="",err="";const kill=setTimeout(()=>p.kill(),120000);
    p.stdout.on("data",d=>out+=d);p.stderr.on("data",d=>err+=d);
    p.on("close",()=>{clearTimeout(kill);stepBusy--;if(out.startsWith("ISO-10303"))reply(200,out,"application/step");else reply(500,{error:"STEP export failed: "+(err.split("\n").filter(Boolean).slice(-1)[0]||"no output")})});
    p.stdin.end(raw);return}
  reply(404,"Not found","text/plain");
  }catch(e){console.error(e);try{reply(500,{error:"Server error"})}catch(_){}}
}).listen(PORT,()=>{console.log(`NPI agents on http://localhost:${PORT}  (model ${MODEL}, releases in ${DATA})`);checkKey()});

const escH=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const INDEX=()=>`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Audecy NPI Agents</title><style>body{font:16px/1.5 "Times New Roman",serif;max-width:640px;margin:10vh auto;padding:0 20px;color:#17150f}a{display:block;padding:14px 16px;border:1px solid #c9a84c;margin:10px 0;color:inherit;text-decoration:none}a:hover{background:#faf4e1}h1{font-weight:600}p{color:#5b564a}</style></head><body><h1>Audecy NPI Agents</h1><p>${keyState.ok?`Agents are live on ${MODEL}.`:`Agents are not connected: ${escH(keyState.message)}.`}</p>${Object.keys(PAGES).map(id=>`<a href="/${id}">${id==="pen"?"Pen":"Hydraulic cylinder"} NPI agents</a>`).join("")}</body></html>`;
