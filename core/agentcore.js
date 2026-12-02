/* ================= Agents =================
   Nine specialist agents, each a separate Claude call with its own role, instructions and
   tools, and an orchestrator agent that reads the project state and decides which agent
   works next. The engine (src/engine.js) and the part design library (src/design.js) are
   the tools: they calculate, the agents decide.
   Connections: your Anthropic API key (browser calls the API directly), server.mjs relay,
   or the viewer's Claude when the page runs inside Claude.                                  */
const A={mode:null,avail:{hosted:false,server:false},model:"",running:false,agent:null,text:"",trace:[],ctl:null,err:"",maxTools:12,plan:[],wait:"",usage:{in:0,out:0,calls:0},conn:{pref:"auto",key:"",base:"https://api.anthropic.com",model:"claude-sonnet-5-5",remember:false,serverUrl:"",serverToken:""}};
const serverBase=()=>(A.conn.serverUrl||(typeof API_BASE!=="undefined"?API_BASE:"")||"").replace(/\/$/,"");
const apiUrl=p=>{const b=serverBase();return b?`${b}/${p.replace(/^\//,"")}`:p};
const serverHeaders=(extra={})=>{const h={...extra};if(A.conn.serverToken)h["x-access-token"]=A.conn.serverToken;return h};
Object.assign(S,{agentSpec:null,agentRead:null,notes:{},out:{},questions:[],answers:[],designs:{},dims:{},showDraft:false});
const MODELS=[["claude-sonnet-5-5","Claude Sonnet 5.5, balanced"],["claude-opus-5-5","Claude Opus 5.5, most capable"],["claude-haiku-5-5","Claude Haiku 5.5, fastest"]];
const PRE_DESIGN=["intake","match","parts","partdesign"];
const specKey=st=>JSON.stringify(S.spec)+(st==="intake"||st==="match"?"":"|"+(S.choice||""))+(PRE_DESIGN.includes(st)?"":"|"+JSON.stringify(S.dims));
const fresh=st=>!!(S.out[st]&&S.out[st].key===specKey(st));
const clip=(o,n=1400)=>{const s=JSON.stringify(o);return s.length>n?s.slice(0,n)+"…":s};
function partsToDesign(){if(A.mode&&!S.showDraft&&!fresh("parts"))return[];return(S.res.parts||[]).filter(p=>p.dec==="New"&&kindOf(p.name)&&!skipDesign(kindOf(p.name))).map(p=>({kind:kindOf(p.name),name:p.name,pn:p.pn}))}
function applyDims(){const d={};for(const [k,v] of Object.entries(S.designs))if(v.pass&&v.derived)Object.assign(d,v.derived);S.dims=d}

/* ---------- shared context ---------- */
function fieldSchema(){const en=k=>SEL[k]?` one of ${SEL[k].map(([v,l])=>`${v} (${l})`).join(", ")}`:"";
  return FORM.concat(["telescopic"]).map(k=>`- ${k}: ${H_LABELS[k]||"Telescopic, true or false"}.${en(k)}${BOOLF.includes(k)||k==="telescopic"?" true or false.":""}${k==="closed"||k==="od"?" 0 lets the engine size it.":""}${k==="load"||k==="pull"?" 0 when not given.":""}${k==="cost"?" 0 when no target.":""}`).join("\n")}
function stateBlock(){const r=S.res;return[
 `CUSTOMER BRIEF:\n"""${S.brief}"""`,
 S.answers.length?`ENGINEER ANSWERS:\n${S.answers.map(a=>`- Q: ${a.q}\n  A: ${a.a}`).join("\n")}`:"",
 S.questions.length?`OPEN QUESTIONS TO THE ENGINEER: ${S.questions.map(q=>q.q).join(" | ")}`:"",
 `SPECIFICATION: ${JSON.stringify(S.spec)}`,
 Object.keys(S.notes).length?`FIELD NOTES: ${JSON.stringify(S.notes)}`:"",
 Object.keys(S.pb.man).length?`SET BY THE ENGINEER, DO NOT CHANGE: ${JSON.stringify(S.pb.man)}`:"",
 `CHECKS NOW: ${JSON.stringify(r.rules.map(x=>({code:x.code,severity:x.severity,field:x.field,message:x.message})))}`,
 S.out.match&&S.out.match.data?`ARCHIVE DECISION: ${S.out.match.data.verdict}${S.out.match.data.record_id?" from "+S.out.match.data.record_id:""}. ${S.out.match.data.reasoning}`:"",
 fresh("parts")?`BOM: ${S.res.parts.map(p=>`${p.name} ${p.dec}${p.src?" ("+p.src+")":""}`).join("; ")}`:"",
 Object.keys(S.designs).length?`PART DESIGNS: ${Object.entries(S.designs).map(([k,v])=>`${k} ${v.pass?"passes":"FAILS "+v.failed.join(", ")}`).join("; ")}`:""].filter(Boolean).join("\n\n")}

/* ---------- tools ---------- */
function cleanFields(f){const out={},bad=[];for(const [k,v0] of Object.entries(f||{})){let v=v0;if(!FORM.includes(k)&&k!=="telescopic"){bad.push(`${k} is not a field`);continue}
  if(k in S.pb.man){bad.push(`${k} was set by the engineer and was left unchanged`);continue}
  if(SEL[k]){if(!SEL[k].some(o=>o[0]===v)){bad.push(`${k} must be one of ${SEL[k].map(o=>o[0]).join(", ")}`);continue}}
  else if(BOOLF.includes(k)||k==="telescopic")v=v===true||v==="true";
  else{v=Number(v);if(!isFinite(v)){bad.push(`${k} must be a number`);continue}}
  out[k]=v}return{out,bad}}
const TOOLS={
 set_spec:{description:"Set specification fields, each with a source ('stated' if the brief or an engineer answer gives it, 'assumed' if you chose it) and a short reason. Returns the full check results for the new specification.",
  inputSchema:{type:"object",properties:{fields:{type:"object",description:"field name to value"},notes:{type:"object",description:"field name to {source, reason}"}},required:["fields","notes"]},
  run:x=>{const {out,bad}=cleanFields(x.fields);S.agentSpec={...(S.agentSpec||S.spec),...out};for(const k of Object.keys(out)){const n=(x.notes||{})[k]||{};S.notes[k]={source:n.source==="stated"?"stated":"assumed",reason:String(n.reason||"").slice(0,200)}}
   S.agentRead=S.brief;S.spec={...S.agentSpec,...S.pb.man};recompute();return{set:Object.keys(out),rejected:bad,...calcFor()}},
  sum:(x,o)=>`Set ${o.set.length} field${o.set.length===1?"":"s"}${o.set.length?": "+o.set.join(", "):""}${o.rejected.length?`. Rejected: ${o.rejected.join("; ")}`:""}. ${o.findings.filter(f=>f.severity==="block").length} blocking, ${o.findings.filter(f=>f.severity==="warn").length} warnings.`},
 ask_engineer:{description:"Record a question for the engineer when missing information matters. Continue with your best assumption and say which.",
  inputSchema:{type:"object",properties:{question:{type:"string"},assumed:{type:"string"}},required:["question"]},
  run:x=>{const q=String(x.question).slice(0,300);if(!S.questions.some(y=>y.q===q)&&!S.answers.some(y=>y.q===q))S.questions.push({q,assumed:String(x.assumed||"").slice(0,200)});return"Recorded for the engineer."},sum:x=>`Asked: ${x.question}`},
 search_archive:{description:"Search the released archive: top matches with gaps against the spec, strong matches excluded (exclusive customer, failed PPAP) and failure lessons that apply. Optional overrides search for a variant.",
  inputSchema:{type:"object",properties:{overrides:{type:"object"},limit:{type:"number"}}},
  run:x=>{const s={...S.spec,...cleanFields(x.overrides).out},g=geometry(s),sr=search(s,g,archive()),n=Math.min(8,Math.max(3,Number(x.limit)||6));
   return{scanned:sr.scanned,matches:sr.matches.slice(0,n).map(m=>({id:m.rec.id,title:m.rec.title,year:m.rec.year,note:recNote(m.rec),score:Math.round(m.score*100),gaps:m.gaps.map(g=>`${g.label}: asked ${g.req}, record ${g.val}`),flags:recFlags(m.rec)})),excluded:sr.excluded.map(e=>({id:e.rec.id,score:Math.round(e.score*100),reason:e.reason})),lessons:sr.lessons.map(l=>({record:l.recId,mode:l.mode,what_happened:l.text,fix:l.effect}))}},
  sum:(x,o)=>`Searched ${inr(o.scanned)} records. Top: ${o.matches.slice(0,3).map(m=>`${m.id} ${m.score}%`).join(", ")||"none"}. ${o.excluded.length} excluded, ${o.lessons.length} lessons.`},
 get_record:{description:"Full details of one archive record by id, with its part numbers.",inputSchema:{type:"object",properties:{id:{type:"string"}},required:["id"]},
  run:x=>{const r=archive().find(y=>y.id===String(x.id));if(!r)throw new Error("No record "+x.id);const pn={};for(const k of Object.keys(PN))pn[k]=PN[k](r);return{...recordView(r),part_numbers:pn}},sum:x=>`Opened ${x.id}.`},
 set_decision:{description:"Record the archive decision: reuse (a released design as drawn), mix (carry over proven parts, design the rest) or new, with the record you build on and the reasoning.",
  inputSchema:{type:"object",properties:{verdict:{type:"string",enum:["reuse","mix","new"]},record_id:{type:"string"},reasoning:{type:"string"}},required:["verdict","reasoning"]},
  run:x=>{const v=String(x.verdict);if(!["reuse","mix","new"].includes(v))throw new Error("verdict must be reuse, mix or new");const sr=S.res.search,rec=x.record_id?archive().find(y=>y.id===String(x.record_id)):null;
   if(x.record_id&&!rec)throw new Error("No record "+x.record_id);
   if(v==="reuse"){const m=sr.matches.find(y=>y.rec.id===(rec&&rec.id));if(!m)throw new Error("Reuse needs a record from the eligible matches.");if(m.gaps.length)throw new Error(`${m.rec.id} has gaps (${m.gaps.map(g=>g.label).join(", ")}), so it cannot be reused as drawn. Use mix.`);if(sr.best.rec.id!==m.rec.id)throw new Error(`Reuse is only possible from the best eligible match ${sr.best.rec.id}.`)}
   S.choice=v;recompute();S.out.match={key:specKey("match"),data:{verdict:v,record_id:rec?rec.id:null,reasoning:String(x.reasoning).slice(0,600)}};return{recorded:v}},
  sum:x=>`Decision: ${x.verdict}${x.record_id?" from "+x.record_id:""}.`},
 component_options:{description:"For each component: the part number it needs, its size, and released parts with the same part number, with flags. Use before set_parts.",inputSchema:{type:"object",properties:{}},
  run:()=>{if(!S.out.match)throw new Error("The archive agent has not decided yet.");const s=S.spec,g=S.res.g,rec=archive().filter(r=>r.status!=="PPAP failed"&&!(r.exclusive&&r.customer!==s.customer));return{decision:S.out.match.data.verdict,components:COMPONENTS.filter(c=>!(c.skip&&c.skip(s))).map(c=>{if(!PN[c.key])return{component:c.name,bought_out:!!c.bought,note:stdPartNote(c.key,s)};const pn=PN[c.key](s),hits=rec.filter(r=>PN[c.key](r)===pn).sort((a,b)=>b.year-a.year).slice(0,3);
   return{component:c.name,needs_pn:pn,length_mm:c.lenKey?g[c.lenKey]:null,bought_out:!!c.bought,released_same_section:hits.map(h=>({record:h.id,year:h.year,length_mm:c.lenKey?r0(geometry(h)[c.lenKey]):null,flags:compFlags(h,c.key)}))}})}},
  sum:(x,o)=>`Looked up ${o.components.length} components.`},
 set_parts:{description:"Record the BOM decisions. decision: carry over, modify, new, bought out. Give the source record for carry over and modify, and a short reason. Parts marked new go to the part design agent.",
  inputSchema:{type:"object",properties:{parts:{type:"array",items:{type:"object",properties:{component:{type:"string"},pn:{type:"string"},decision:{type:"string"},source_record:{type:"string"},reason:{type:"string"}},required:["component","decision","reason"]}}},required:["parts"]},
  run:x=>{const ok=["carry over","modify","new","bought out"];const parts=(x.parts||[]).slice(0,16).map(p=>{const d=String(p.decision||"").toLowerCase();if(!ok.includes(d))throw new Error(`decision for ${p.component} must be one of ${ok.join(", ")}`);return{name:String(p.component).slice(0,60),pn:String(p.pn||"").slice(0,30),dec:d==="carry over"?"Carry over":d==="modify"?"Modify":d==="new"?"New":"Bought out",src:p.source_record?String(p.source_record).slice(0,12):null,why:String(p.reason||"").slice(0,240),bought:d==="bought out",key:"agent"}});
   S.out.parts={key:specKey("parts"),data:parts};recompute();const nd=partsToDesign();for(const k of Object.keys(S.designs))if(!nd.some(p=>p.kind===k))delete S.designs[k];applyDims();recompute();return{recorded:parts.length,to_design:nd.map(p=>p.kind)}},sum:(x,o)=>`Recorded ${o.recorded} parts; ${o.to_design.length} to design.`},
 new_parts:{description:"The parts marked new that need designing, each with its interfaces, loads, catalogue housings, materials and current design status.",inputSchema:{type:"object",properties:{}},
  run:()=>{if(!fresh("parts"))throw new Error("The BOM agent has not decided the parts for the current specification.");const g=geometry({...S.spec,dims:S.dims});return partsToDesign().map(p=>({kind:p.kind,name:p.name,pn:p.pn,brief:partBrief(p.kind,S.spec,g),status:S.designs[p.kind]?(S.designs[p.kind].pass?"designed, passes":"designed, fails: "+S.designs[p.kind].failed.join("; ")):"not designed"}))},
  sum:(x,o)=>`${o.length} new part${o.length===1?"":"s"} to design: ${o.map(p=>p.kind).join(", ")||"none"}.`},
 check_part:{description:"Check a proposed part design without saving it. Returns every check with value, limit and pass or fail.",inputSchema:{type:"object",properties:{kind:{type:"string",enum:["gland","piston","base","rodEnd","seal","tube","rod"]},params:{type:"object"}},required:["kind","params"]},
  run:x=>{const k=String(x.kind),g=geometry({...S.spec,dims:S.dims}),r=checkPart(k,x.params||{},S.spec,g);return{pass:r.pass,failed:r.checks.filter(c=>!c.ok).map(c=>`${c.name}: ${c.value} against ${c.limit}`),checks:r.checks.length}},
  sum:(x,o)=>`Checked ${x.kind}: ${o.pass?"passes":"fails "+o.failed.length}.`},
 save_part:{description:"Save a part design: kind, params (dimensions in mm, material key), and notes on the design choices. Runs every check; a failing design is saved as failing. Passing designs set the assembly dimensions.",
  inputSchema:{type:"object",properties:{kind:{type:"string",enum:["gland","piston","base","rodEnd","seal","tube","rod"]},params:{type:"object"},notes:{type:"string"}},required:["kind","params","notes"]},
  run:x=>{const k=String(x.kind);if(!partsToDesign().some(p=>p.kind===k))throw new Error(`${k} is not a new part in the BOM.`);const g=geometry({...S.spec,dims:S.dims}),r=checkPart(k,x.params||{},S.spec,g);
   S.designs[k]={params:x.params,notes:String(x.notes||"").slice(0,400),checks:r.checks,pass:r.pass,failed:r.checks.filter(c=>!c.ok).map(c=>c.name),derived:r.derived,at:Date.now()};applyDims();recompute();
   if(partsToDesign().every(p=>S.designs[p.kind]))S.out.partdesign={...(S.out.partdesign||{}),key:specKey("partdesign")};
   return{saved:k,pass:r.pass,failed:S.designs[k].failed,assembly:{closed_min_mm:S.res.g.minClosed,closed_mm:S.res.g.closed}}},
  sum:(x,o)=>`Saved ${x.kind}: ${o.pass?"passes":"fails "+o.failed.length+" checks"}. Closed length now ${o.assembly.closed_mm} mm.`},
 set_design_notes:{description:"Record the design review: what was checked, what changed and why, open risks.",inputSchema:{type:"object",properties:{notes:{type:"string"},risks:{type:"array",items:{type:"string"}}},required:["notes"]},
  run:x=>{S.out.design={key:specKey("design"),data:{notes:String(x.notes).slice(0,900),risks:(x.risks||[]).slice(0,8).map(t=>String(t).slice(0,200))}};return"Recorded."},sum:()=>"Recorded the design review."},
 plant_fit:{description:"Process flow with the machine for each operation, monthly machine load, and plant findings. Optional volume for a what if.",inputSchema:{type:"object",properties:{volume:{type:"number"}}},
  run:x=>{const s={...S.spec,dims:S.dims,...(x.volume?{vol:Number(x.volume)}:{})},g=geometry(s),ops=processPlan(s,g),ld=loadCheck(ops,s.vol);return{volume:s.vol,new_parts:partsToDesign().map(p=>p.kind),operations:ops.map(o=>({op:o.op,name:o.name,machine:o.mc||"none",minutes:o.min,note:o.note})),machine_load:ld.map(l=>({machine:l.id,name:l.name,load_pct:l.pct})),findings:rules(s,g,{load:ld}).filter(f=>PLANT_CODES.test(f.code)).map(f=>f.message)}},
  sum:(x,o)=>`Planned ${o.operations.length} operations at ${inr(o.volume)} a month; highest load ${Math.max(...o.machine_load.map(l=>l.load_pct))}%.`},
 set_plant_actions:{description:"Record plant actions: issue, action, owner.",inputSchema:{type:"object",properties:{actions:{type:"array",items:{type:"object",properties:{issue:{type:"string"},action:{type:"string"},owner:{type:"string"}},required:["issue","action"]}}},required:["actions"]},
  run:x=>{S.out.plant={key:specKey("plant"),data:(x.actions||[]).slice(0,10).map(a=>({issue:String(a.issue).slice(0,200),action:String(a.action).slice(0,240),owner:String(a.owner||"").slice(0,60)}))};return"Recorded."},sum:x=>`Recorded ${(x.actions||[]).length} plant actions.`},
 cost_estimate:{description:"Should cost per unit: material, plating, machine time, overhead, margin, price, tooling capex for new parts. Optional volume for a what if.",inputSchema:{type:"object",properties:{volume:{type:"number"}}},
  run:x=>{const s={...S.spec,dims:S.dims,...(x.volume?{vol:Number(x.volume)}:{})},g=geometry(s),ops=processPlan(s,g),c=costing(s,g,ops,S.res.parts);return{volume:s.vol,material:Object.fromEntries(c.mat),plating:c.plating,machine:c.machine,paint:c.paint,outsourced:c.outsourced,direct:c.direct,overhead:c.over,margin:c.margin,price_per_unit:c.price,tooling_capex:c.capex,target:s.cost||null}},
  sum:(x,o)=>`Costed: Rs ${inr(o.price_per_unit)} each${o.target?`, target Rs ${inr(o.target)}`:""}.`},
 set_quote:{description:"Record the quote: summary for the customer, price per unit you stand behind, risks, assumptions.",inputSchema:{type:"object",properties:{summary:{type:"string"},price_rs:{type:"number"},risks:{type:"array",items:{type:"string"}},assumptions:{type:"array",items:{type:"string"}}},required:["summary"]},
  run:x=>{S.out.cost={key:specKey("cost"),data:{summary:String(x.summary).slice(0,900),price:Number(x.price_rs)||null,risks:(x.risks||[]).slice(0,8).map(t=>String(t).slice(0,200)),assumptions:(x.assumptions||[]).slice(0,8).map(t=>String(t).slice(0,200))}};return"Recorded."},sum:()=>"Recorded the quote."},
 fmea_context:{description:"Inputs for the FMEA and control plan: design numbers, part designs, operations, inspection characteristics with classes, archive lessons.",inputSchema:{type:"object",properties:{}},
  run:()=>{const r=S.res;return{application:appLabel(),checks:calcFor(),part_designs:Object.fromEntries(Object.entries(S.designs).map(([k,v])=>[k,{params:v.params,pass:v.pass}])),operations:r.ops.map(o=>`${o.op} ${o.name}`),characteristics:r.chars.map(c=>({op:c.op,char:c.char,class:c.cls||"",nominal:c.nom,tol:c.tol,unit:c.unit,gauge:c.gauge})),lessons:r.search.lessons.map(l=>({record:l.recId,mode:l.mode,fix:l.effect}))}},sum:()=>"Read the FMEA inputs."},
 set_dfmea:{description:"Record the design FMEA. S, O, D are 1 to 10; the page works out action priority.",inputSchema:{type:"object",properties:{rows:{type:"array",items:{type:"object",properties:{item:{type:"string"},mode:{type:"string"},effect:{type:"string"},S:{type:"number"},cause:{type:"string"},O:{type:"number"},prevention:{type:"string"},detection:{type:"string"},D:{type:"number"},action:{type:"string"},source:{type:"string"}},required:["item","mode","effect","S","cause","O","D"]}}},required:["rows"]},
  run:x=>{const n=v=>{v=Math.round(Number(v));if(!(v>=1&&v<=10))throw new Error("S, O and D must be 1 to 10");return v};const rows=(x.rows||[]).slice(0,20).map(y=>{const S_=n(y.S),O=n(y.O),D=n(y.D);return{item:String(y.item).slice(0,60),mode:String(y.mode).slice(0,120),effect:String(y.effect).slice(0,120),S:S_,cause:String(y.cause).slice(0,160),O,prev:String(y.prevention||"").slice(0,160),det:String(y.detection||"").slice(0,160),D,ap:ap(S_,O,D),action:String(y.action||"None needed").slice(0,200),source:String(y.source||"Quality agent").slice(0,40)}});
   S.out.docs={...(S.out.docs||{}),key:specKey("docs"),fmea:rows};recompute();return{recorded:rows.length,high_without_action:rows.filter(r=>r.ap==="High"&&r.action==="None needed").map(r=>r.mode)}},
  sum:(x,o)=>`Recorded ${o.recorded} DFMEA rows${o.high_without_action.length?`; ${o.high_without_action.length} High rows lack an action`:""}.`},
 set_control_plan:{description:"Record the control plan. class is CC, SC or empty.",inputSchema:{type:"object",properties:{rows:{type:"array",items:{type:"object",properties:{op:{type:"number"},step:{type:"string"},characteristic:{type:"string"},class:{type:"string"},spec:{type:"string"},method:{type:"string"},sample:{type:"string"},frequency:{type:"string"},control:{type:"string"},reaction:{type:"string"}},required:["op","characteristic","spec","method"]}}},required:["rows"]},
  run:x=>{const rows=(x.rows||[]).slice(0,30).map(y=>({op:Number(y.op)||0,step:String(y.step||"").slice(0,80),char:String(y.characteristic).slice(0,100),cls:["CC","SC"].includes(String(y.class).toUpperCase())?String(y.class).toUpperCase():"",spec:String(y.spec).slice(0,80),method:String(y.method).slice(0,80),sample:String(y.sample||"").slice(0,40),freq:String(y.frequency||"").slice(0,40),control:String(y.control||"").slice(0,80),react:String(y.reaction||"").slice(0,120)}));
   S.out.docs={...(S.out.docs||{}),key:specKey("docs"),cp:rows};recompute();return{recorded:rows.length}},sum:(x,o)=>`Recorded ${o.recorded} control plan rows.`},
 release_checks:{description:"Release checklist, open questions, agents not run or out of date, part designs failing, blocking findings.",inputSchema:{type:"object",properties:{}},
  run:()=>({checks:releaseChecks().map(c=>({check:c.label,ok:c.ok,warning_only:!!c.warn})),open_questions:S.questions.map(q=>q.q),agents_missing_or_stale:Object.keys(AG).filter(a=>a!=="release"&&!fresh(AG[a].gate)).map(a=>AG[a].label),failing_part_designs:Object.entries(S.designs).filter(([k,v])=>!v.pass).map(([k,v])=>`${k}: ${v.failed.join(", ")}`),blocking_findings:S.res.rules.filter(r=>r.severity==="block").map(r=>r.message)}),sum:(x,o)=>`Release: ${o.checks.filter(c=>!c.ok).length} open checks, ${o.agents_missing_or_stale.length} agents to run.`},
 set_review:{description:"Record the release review: ready or not, summary, open items.",inputSchema:{type:"object",properties:{ready:{type:"boolean"},summary:{type:"string"},open_items:{type:"array",items:{type:"string"}}},required:["ready","summary"]},
  run:x=>{S.out.release={key:specKey("release"),data:{ready:!!x.ready,summary:String(x.summary).slice(0,900),open:(x.open_items||[]).slice(0,10).map(t=>String(t).slice(0,200))}};return"Recorded."},sum:x=>`Review: ${x.ready?"ready":"not ready"}.`}};
function makeTools(names){const TT={...TOOLS,...PACK_TOOLS};return names.filter(n=>TT[n]).slice(0,A.maxTools).map(n=>({name:n,description:TT[n].description,inputSchema:TT[n].inputSchema,execute:async(input)=>{const t={tool:n,input,state:"running",agent:A.agent};A.trace.push(t);paintAgent();
  try{const o=await TT[n].run(input||{});t.state="ok";t.sum=TT[n].sum(input||{},o);paintAgent();return o}catch(e){t.state="error";t.sum=String(e.message||e);paintAgent();throw e}}}))}

/* ---------- the agents ---------- */
const GATE_AGENT=Object.fromEntries(Object.entries(AG).map(([k,v])=>[v.gate,k]));

/* ---------- connections ---------- */
function loadConn(){try{const s=JSON.parse(sessionStorage.getItem("npi-conn")||localStorage.getItem("npi-conn")||"null");if(s)Object.assign(A.conn,s)}catch(e){}
  try{const q=new URLSearchParams(location.search);if(q.get("server"))A.conn.serverUrl=q.get("server").trim();if(q.get("token"))A.conn.serverToken=q.get("token").trim()}catch(e){}}
function saveConn(){const c=JSON.stringify(A.conn);try{sessionStorage.setItem("npi-conn",c);if(A.conn.remember)localStorage.setItem("npi-conn",c);else localStorage.removeItem("npi-conn")}catch(e){}}
function pickMode(){const p=A.conn.pref,canKey=!A.avail.hosted&&!!A.conn.key;A.mode=p==="hosted"&&A.avail.hosted?"hosted":p==="server"&&A.avail.server?"server":p==="api"&&canKey?"api":p!=="auto"?null:A.avail.hosted?"hosted":canKey?"api":A.avail.server?"server":null}
async function detectAgent(){loadConn();try{if(window.claude&&window.claude.use){const sample=await claude.use("sample");if(sample){A.sample=sample;A.avail.hosted=true;try{const l=await sample.limits();if(!l.tools)A.avail.hosted=false;else A.maxTools=l.tools.maxCount||12}catch(e){}}}}catch(e){}
  if(!window.claude){try{const r=await fetch(apiUrl("api/health"),{cache:"no-store"});if(r.ok){const j=await r.json();if(j){A.onServer=true;A.avail.step=!!j.step;A.avail.vendor=!!j.vendor;A.serverMsg=j.ok?"":String(j.keyMessage||"the server has no working API key");if(j.ok){A.avail.server=true;A.model=String(j.model||"")}}}}catch(e){}}
  pickMode();agentReady()}
function agentReady(){const f=document.activeElement&&document.activeElement.id;if(f==="brief"||(f||"").startsWith("f-")){paintAgent();renderShell();return}const y=$("#main").scrollTop;render();$("#main").scrollTop=y}
/* Calls the Messages API with the agent's tools until the model stops asking for them.
   Retries rate limits and overloads with backoff, caches the system prompt and tools,
   runs tool calls one after another (they change shared state), caps tool output. */
const sleep=(ms,signal)=>new Promise((ok,no)=>{const t=setTimeout(ok,ms);signal&&signal.addEventListener("abort",()=>{clearTimeout(t);no({code:"cancelled"})},{once:true})});
async function postRetry(url,headers,body,signal,onWait){for(let i=0;;i++){let res;try{res=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),signal})}catch(e){if(e&&e.name==="AbortError")throw{code:"cancelled"};if(i>=4)throw{code:"upstream_error",message:"Could not reach the model: "+(e.message||e)};await sleep(2000*2**i,signal);continue}
  if(res.ok)return res.json();let j={};try{j=await res.json()}catch(e){}const m=(j.error&&j.error.message)||("HTTP "+res.status),retry=[408,409,429,500,502,503,504,529].includes(res.status)||/overloaded/i.test(m);
  if(!retry||i>=5)throw{code:res.status===401||res.status===403?"bad_key":res.status===429?"rate_limited":"upstream_error",message:m};
  const ra=Number(res.headers.get("retry-after"))||0,wait=Math.min(60000,Math.max(ra*1000,1500*2**i));onWait&&onWait(`${res.status===429?"Rate limited":"Model busy"}, retrying in ${Math.round(wait/1000)} s`);await sleep(wait,signal)}}
async function apiLoop(url,headers,system,prompt,tools,onText,signal){const msgs=[{role:"user",content:prompt}],apiTools=tools.map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema||{type:"object",properties:{}}}));let all="";
 if(apiTools.length)apiTools[apiTools.length-1].cache_control={type:"ephemeral"};
 const sys=[{type:"text",text:system,cache_control:{type:"ephemeral"}}];
 for(let round=0;round<24;round++){const body={model:A.conn.model,max_tokens:8192,system:sys,messages:msgs};if(apiTools.length)body.tools=apiTools;
  const j=await postRetry(url,headers,body,signal,w=>{A.wait=w;paintAgent()});A.wait="";
  if(j.usage){A.usage.in+=(j.usage.input_tokens||0)+(j.usage.cache_read_input_tokens||0)+(j.usage.cache_creation_input_tokens||0);A.usage.out+=j.usage.output_tokens||0;A.usage.calls++}
  const blocks=(j.content||[]).filter(b=>b.type==="text"||b.type==="tool_use"),txt=blocks.filter(b=>b.type==="text").map(b=>b.text).join("");if(txt){all+=(all?"\n\n":"")+txt;onText&&onText({text:all,delta:txt})}
  msgs.push({role:"assistant",content:blocks.length?blocks:[{type:"text",text:"(no output)"}]});const uses=blocks.filter(b=>b.type==="tool_use");
  if(j.stop_reason==="max_tokens"&&!uses.length){msgs.push({role:"user",content:"Continue from where you stopped."});continue}
  if(!uses.length)return all;
  const results=[];for(const u of uses){if(signal&&signal.aborted)throw{code:"cancelled"};const t=tools.find(x=>x.name===u.name);
   try{if(!t)throw new Error("Unknown tool "+u.name+". Available: "+tools.map(x=>x.name).join(", "));let o=await t.execute(u.input||{});o=typeof o==="string"?o:JSON.stringify(o);if(o.length>24000)o=o.slice(0,24000)+" …(cut, ask for less)";results.push({type:"tool_result",tool_use_id:u.id,content:o})}
   catch(e){results.push({type:"tool_result",tool_use_id:u.id,content:"Error: "+(e&&e.message||e),is_error:true})}}
  msgs.push({role:"user",content:results})}
 return all+"\n\n(Stopped after 24 tool rounds.)"}
async function callModel({system,prompt,tools=[],onText,signal}){
 if(A.mode==="hosted"){const opt={onText,signal,modelTier:"default"};if(tools.length)opt.tools=tools.map(t=>({name:t.name,description:t.description,inputSchema:t.inputSchema,execute:t.execute}));else opt.cache=false;const {text}=await A.sample(`${system}\n\n${prompt}`,opt);return text}
 if(A.mode==="api")return apiLoop(`${A.conn.base.replace(/\/$/,"")}/v1/messages`,{"content-type":"application/json","x-api-key":A.conn.key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},system,prompt,tools,onText,signal);
 if(A.mode==="server")return apiLoop(apiUrl("api/messages"),serverHeaders({"content-type":"application/json"}),system,prompt,tools,onText,signal);
 throw{code:"not_connected",message:"No agent connection"}}

/* ---------- running one agent ---------- */
async function runAgent(id,instruction,keepTrace){if(!A.mode){A.err="No agent connection. Open Connection to add an API key.";paintAgent();return false}
 const ag=id==="chat"?null:AG[id];A.agent=id;A.text="";A.err="";if(!keepTrace)A.trace=[];A.ctl=A.ctl||new AbortController();paintAgent();
 const system=`AGENT: ${id}\n${COMMON}\n\n${ag?ag.role:"You are the lead engineering agent answering the engineer directly. Use the tools to do what they ask."}`;
 const prompt=`${stateBlock()}\n\n${ag?`YOUR TASK:\n${ag.task()}`:""}${instruction?`\n\n${ag?"INSTRUCTION FROM THE ORCHESTRATOR":"ENGINEER'S MESSAGE"}: ${instruction}`:""}`;
 const tools=makeTools(ag?ag.tools:CHAT_TOOLS);
 const start=A.trace.length;
 try{const text=await callModel({system,prompt,tools,onText:({text})=>{A.text=text;paintAgent()},signal:A.ctl.signal});A.text=text;
  if(ag){const st=ag.gate;S.out[st]={...(S.out[st]||{}),key:specKey(st),summary:text,at:Date.now(),steps:A.trace.slice(start).map(t=>({tool:t.tool,sum:t.sum,state:t.state}))};if(st==="intake"){S.agentRead=S.brief;if(!S.agentSpec)S.agentSpec={...S.spec}}}
  log(`${ag?ag.label:"Lead agent"}: done.`);return true}
 catch(e){A.text=e&&e.text?e.text:A.text;A.err=agentError(e);return false}}
async function runStage(gate,instruction){if(A.running)return;A.running=true;A.ctl=new AbortController();A.plan=[];const ok=await runAgent(gate==="chat"?"chat":GATE_AGENT[gate],instruction);A.running=false;A.ctl=null;recompute();const y=$("#main").scrollTop;render();$("#main").scrollTop=y;return ok}
function agentError(e){const c=e&&e.code;return c==="cancelled"||(e&&e.name==="AbortError")?"Stopped.":c==="bad_key"?"The API key was refused. Check it in Connection.":c==="not_granted"?"Claude was not allowed for this page.":c==="rate_limited"?"Rate or usage limit reached. Try again later.":c==="session_expired"?"Sign in again to use the agent.":c==="refused"?"Claude declined this request.":`The agent stopped: ${String(e&&e.message||e).slice(0,180)}`}

/* ---------- orchestrator ---------- */
function projectStatus(){const nd=partsToDesign();return{agents:Object.fromEntries(Object.entries(AG).map(([k,v])=>[k,{label:v.label,status:fresh(v.gate)?"current":S.out[v.gate]?"out of date":"not run"}])),
 blocking_findings:S.res.rules.filter(r=>r.severity==="block").map(r=>`${r.code} ${r.message}`),warnings:S.res.rules.filter(r=>r.severity==="warn").map(r=>`${r.code} ${r.message}`),open_questions:S.questions.map(q=>q.q),
 decision:S.out.match&&S.out.match.data?S.out.match.data.verdict:null,new_parts:nd.map(p=>p.kind),part_designs:Object.fromEntries(nd.map(p=>[p.kind,S.designs[p.kind]?(S.designs[p.kind].pass?"passes":"fails"):"not designed"])),release_review:S.out.release&&S.out.release.data?(S.out.release.data.ready?"ready":"not ready"):null}}
function orchPrompt(){return`AGENT: orchestrator
You are the orchestrator of Audecy's ${ORCH_DOMAIN} NPI agents. You read the project status and decide which agent works next and what to tell it. You do not do engineering yourself.
Agents: ${Object.entries(AG).map(([k,v])=>`${k} (${v.label}: ${v.role.replace(/^You are the [^.]+\. /,"")})`).join("; ")}.
${ORDER_TEXT}
Reply with only a JSON object: {"next": "<agent id or done>", "instruction": "<what to focus on, one or two sentences>", "reason": "<one sentence>"}`}
async function planNext(feedback){const prompt=`PROJECT STATUS: ${JSON.stringify(projectStatus())}\n\n${stateBlock()}\n\nSTEPS SO FAR: ${A.plan.map(p=>p.next).join(", ")||"none"}${feedback?`\n\nNOTE: ${feedback}`:""}`;
 for(let t=0;t<2;t++){const text=await callModel({system:orchPrompt(),prompt:t?prompt+"\n\nYour last reply was not a valid plan. Reply with only the JSON object.":prompt,signal:A.ctl.signal});const m=text.match(/\{[\s\S]*\}/);let j=null;try{j=m&&JSON.parse(m[0])}catch(e){}
  if(j&&(j.next==="done"||AG[j.next]))return{next:String(j.next),instruction:String(j.instruction||"").slice(0,600),reason:String(j.reason||"").slice(0,300)}}
 throw{message:"The orchestrator did not reply with a valid plan twice."}}
async function runOrchestrated(){if(A.running)return;if(!A.mode){A.err="No agent connection. Open Connection to add an API key.";paintAgent();return}
 A.running=true;A.ctl=new AbortController();A.plan=[];A.trace=[];A.err="";render();
 try{for(let step=0;step<24;step++){A.agent="orchestrator";A.text="Planning the next step";paintAgent();const p=await planNext();A.plan.push(p);paintAgent();
   if(p.next==="done"){const open=Object.entries(AG).filter(([k,v])=>!fresh(v.gate)&&!(v.optional&&v.optional()));if(open.length&&!A.plan.slice(0,-1).some(x=>x.pushedBack)){p.pushedBack=true;const q=await planNext(`You said done, but these agents are not current: ${open.map(([k])=>k).join(", ")}. Run them, or say done again only if they truly cannot run.`);A.plan.push(q);if(q.next==="done")break;Object.assign(p,{});p.next=q.next;p.instruction=q.instruction}else break}const last3=A.plan.slice(-3).map(x=>x.next);if(last3.length===3&&last3.every(x=>x===p.next)){A.err=`Stopped: the orchestrator picked ${AG[p.next].label} three times in a row.`;break}
   S.gate=AG[p.next].gate;render();const ok=await runAgent(p.next,p.instruction,true);recompute();if(!ok)break;render()}}
 catch(e){A.err=agentError(e)}
 A.running=false;A.ctl=null;A.agent=null;recompute();render()}

/* ---------- panels ---------- */
function usageNote(){return A.usage.calls?` · ${A.usage.calls} model calls, ${Math.round(A.usage.in/1000)}k in, ${Math.round(A.usage.out/1000)}k out tokens`:""}
function agentStatus(){return A.mode==="hosted"?"Claude in this page":A.mode==="api"?`Your API key, ${A.conn.model}`:A.mode==="server"?`Server relay${A.model?", "+A.model:""}`:A.serverMsg?`Not connected: ${A.serverMsg}`:"Not connected"}
function agentPanelHtml(gate){const id=GATE_AGENT[gate],ag=AG[id],o=S.out[gate],stale=o&&o.key!==specKey(gate),briefStale=gate==="intake"&&S.agentRead&&S.agentRead!==S.brief,dis=A.running||!A.mode?"disabled":"";
 const body=`<div class="agent" id="agentbox">
 <div class="arow"><button class="btn primary" id="agentrun" ${dis}>${o?"Run again":"Run"}: ${esc(ag.label)}</button>${A.running?`<button class="btn" id="agentstop">Stop</button>`:""}<button class="btn" id="agentall" ${dis}>Run all agents</button><button class="linkbtn" id="connbtn2">${esc(agentStatus()+usageNote())}</button></div>
 ${!A.mode?`<p class="hint">No agent connection. Open <b>Connection</b> at the top to paste your Anthropic API key${A.avail.server?" or use the server relay":""}. Without it, calculations still run but no decisions are made.</p>`:""}
 ${briefStale?`<p class="hint warnline">The brief changed after the requirements agent read it. Run it again.</p>`:""}
 ${stale?`<p class="hint warnline">Inputs changed after this agent ran. Run it again.</p>`:""}
 ${A.plan.length?`<details class="steps" ${A.running?"open":""}><summary>Orchestrator: ${A.plan.length} step${A.plan.length>1?"s":""}</summary><ol class="trace">${A.plan.map(p=>`<li><b>${esc(AG[p.next]?AG[p.next].label:"Done")}</b> ${esc(p.reason)}${p.instruction?` <em>${esc(p.instruction)}</em>`:""}</li>`).join("")}</ol></details>`:""}
 <div id="agentlive"></div>
 ${S.questions.length?`<div class="qs"><b>Questions from the agents</b>${S.questions.map((q,i)=>`<div class="q"><p>${esc(q.q)}${q.assumed?` <em>Meanwhile: ${esc(q.assumed)}</em>`:""}</p><div class="arow"><input id="qa-${i}" placeholder="Your answer" aria-label="Answer"><button class="btn" data-qa="${i}">Answer</button></div></div>`).join("")}<p class="hint">Answers go to every agent from its next run.</p></div>`:""}
 ${o&&!stale?stageResult(gate):""}
 <div class="arow chat"><input id="agentmsg" aria-label="Message to the agents" placeholder="Tell the lead agent, for example: ${esc(CHAT_EXAMPLE)}" ${dis}><button class="btn" id="agentsend" ${dis}>Send</button></div></div>`;
 return panel(ag.label,body,`<span class="count">${A.running&&A.agent===id?"Working":o&&!stale?"Done "+new Date(o.at||Date.now()).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):A.mode?"Ready":"Offline"}</span>`,"agentpanel")}
function stageResult(st){const o=S.out[st];const sumHtml=o.summary&&!(A.running&&A.agent===GATE_AGENT[st])?`<div class="asum">${esc(o.summary)}</div>`:"";const d=o.data;let extra="";
 if(st==="match"&&d)extra=`<p><b>${esc({reuse:"Reuse",mix:"Mix",new:"New"}[d.verdict])}${d.record_id?" from "+esc(d.record_id):""}.</b> ${esc(d.reasoning)}</p>`;
 if(st==="design"&&d)extra=`<p>${esc(d.notes)}</p>${d.risks.length?`<ul class="rlist">${d.risks.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}`;
 if(st==="plant"&&d)extra=`<div class="tw"><table><thead><tr><th>Issue</th><th>Action</th><th>Owner</th></tr></thead><tbody>${d.map(a=>`<tr><td>${esc(a.issue)}</td><td>${esc(a.action)}</td><td>${esc(a.owner)}</td></tr>`).join("")}</tbody></table></div>`;
 if(st==="cost"&&d)extra=`<p>${esc(d.summary)}</p>${d.price?`<p><b>Price the agent stands behind: Rs ${inr(d.price)}</b></p>`:""}${d.risks.length?`<p class="hint">Risks</p><ul class="rlist">${d.risks.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}${d.assumptions.length?`<p class="hint">Assumptions</p><ul class="rlist">${d.assumptions.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}`;
 if(st==="release"&&d)extra=`<p><b>${d.ready?"Ready to release.":"Not ready."}</b> ${esc(d.summary)}</p>${d.open.length?`<ul class="rlist">${d.open.map(t=>`<li>${esc(t)}</li>`).join("")}</ul>`:""}`;
 const steps=o.steps&&o.steps.length&&!(A.running&&A.agent===GATE_AGENT[st])?`<details class="steps"><summary>${o.steps.length} tool call${o.steps.length>1?"s":""}</summary><ol class="trace">${o.steps.map(t=>`<li class="${t.state}"><span class="mono">${esc(t.tool)}</span> ${esc(t.sum||"")}</li>`).join("")}</ol></details>`:"";
 return extra+sumHtml+steps}
function paintAgent(){const live=$("#agentlive");if(!live)return;const id=GATE_AGENT[S.gate],here=A.agent===id||A.agent==="chat"||A.agent==="orchestrator",show=here&&(A.running||A.err||(A.agent==="chat"&&A.trace.length));
 const cur=A.trace.filter(t=>t.agent===A.agent);live.innerHTML=show?`${A.running&&cur.length?`<ol class="trace">${cur.map(t=>`<li class="${t.state}"><span class="mono">${esc(t.tool)}</span> ${esc(t.sum||"running")}</li>`).join("")}</ol>`:""}${A.wait?`<p class="hint">${esc(A.wait)}</p>`:""}${A.running&&!A.text?`<p class="hint thinking">Thinking</p>`:""}${A.running&&A.text?`<div class="asum">${esc(A.text)}</div>`:""}${A.err?`<p class="hint errline">${esc(A.err)}</p>`:""}`:(A.err&&!A.running?`<p class="hint errline">${esc(A.err)}</p>`:"");
 const run=$("#agentrun");if(run)run.disabled=A.running||!A.mode}
function bindAgent(){const on=(id,f)=>{const el=$("#"+id);if(el)el.addEventListener("click",f)};
 on("agentrun",()=>runStage(S.gate));on("agentall",()=>runOrchestrated());on("agentstop",()=>A.ctl&&A.ctl.abort());on("connbtn2",openConn);
 on("agentsend",()=>{const v=$("#agentmsg").value.trim();if(v)runStage("chat",v)});const m=$("#agentmsg");if(m)m.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();$("#agentsend").click()}});
 document.querySelectorAll("[data-qa]").forEach(b=>b.addEventListener("click",()=>{const i=+b.dataset.qa,v=$("#qa-"+i).value.trim();if(!v)return;const q=S.questions.splice(i,1)[0];S.answers.push({q:q.q,a:v.slice(0,300)});log("Answered an agent question.");render()}));
 paintAgent()}
function applyAgentOverlay(r){if(fresh("parts")&&S.out.parts.data)r.parts=S.out.parts.data;
 if(fresh("docs")){if(S.out.docs.fmea)r.fmea=S.out.docs.fmea;if(S.out.docs.cp)r.cp=S.out.docs.cp}
 r.reusePct=r.parts.length?Math.round(r.parts.filter(p=>p.dec!=="New").length/r.parts.length*100):0;return r}
const decided=st=>!A.mode||S.showDraft||fresh(st);
function emptyState(st,what){return`<div class="empty"><p><b>${esc(what)}</b></p><p class="hint">${A.mode?`Run the ${esc(AG[GATE_AGENT[st]].label.toLowerCase())}, or Run all agents.`:"Connect an agent first."}</p><button class="linkbtn" data-draft="1">Show the rule based draft instead</button></div>`}

/* ---------- part design page ---------- */
function partDesignPage(){const nd=partsToDesign(),pd=S.out.partdesign;
 if(A.mode&&!S.showDraft&&!fresh("parts"))return head("New part design","The part design agent designs every part the BOM agent marks new.",nextBtn())+emptyState("parts","The BOM agent has not decided the parts for the current specification.");return head("New part design",`${nd.length?`${nd.length} part${nd.length>1?"s":""} marked new by the BOM. The part design agent sizes each one and every check must pass.`:"No new parts in the BOM."}`,nextBtn())+
 (nd.length?nd.map(p=>{const d=S.designs[p.kind];if(!d)return panel(`${p.name} · ${p.pn}`,`<p class="hint">Not designed yet.</p>`);const g=geometry({...S.spec,dims:S.dims});
  return panel(`${p.name} · ${p.pn}`,`<div class="two"><div>${drawPart(p.kind,d.params,S.spec)}${d.notes?`<p class="asum">${esc(d.notes)}</p>`:""}${S.downloads?`<button class="btn" data-dlpart="${esc(p.kind)}">Drawing (SVG)</button>`:""}</div><div><table><thead><tr><th>Check</th><th class="num">Value</th><th class="num">Limit</th><th></th></tr></thead><tbody>${d.checks.map(c=>`<tr><td>${esc(c.name)}</td><td class="num">${c.value}</td><td class="num">${c.limit}</td><td>${tag(c.ok?"pass":"fail")}</td></tr>`).join("")}</tbody></table><details class="steps"><summary>Parameters</summary><pre class="mono pre">${esc(JSON.stringify(d.params,null,1))}</pre></details></div></div>`,tag(d.pass?"passes":"fails",d.pass?"pass":"fail"))}).join(""):"")}

/* ---------- connection dialog ---------- */
function openConn(){const c=A.conn,dlg=document.createElement("div");dlg.className="overlay";dlg.id="conn";
 const inClaude=!!window.claude;
 dlg.innerHTML=`<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="connh"><div class="panelhead"><h2 id="connh">Agent connection</h2><button class="btn" id="connx">Close</button></div><div class="panelbody">
 <fieldset class="opts"><legend>Where the agents run</legend>
 <label class="check"><input type="radio" name="pref" value="auto" ${c.pref==="auto"?"checked":""}> Automatic: ${A.avail.hosted?"Claude in this page":"API key if given, else the server relay"}</label>
 <label class="check"><input type="radio" name="pref" value="api" ${c.pref==="api"?"checked":""} ${inClaude?"disabled":""}> My Anthropic API key, called from this browser${inClaude?" (not possible inside Claude: use Claude in this page)":""}</label>
 <label class="check"><input type="radio" name="pref" value="server" ${c.pref==="server"?"checked":""} ${A.avail.server?"":"disabled"}> Server relay, key kept on the server ${A.avail.server?`(found, ${esc(A.model)})`:"(not found: start server.mjs)"}</label>
 <label class="check"><input type="radio" name="pref" value="hosted" ${c.pref==="hosted"?"checked":""} ${A.avail.hosted?"":"disabled"}> Claude in this page, on the viewer's Claude plan ${A.avail.hosted?"":"(only inside Claude)"}</label></fieldset>
 <div class="form" style="grid-template-columns:1fr 1fr"><label class="f" style="grid-column:1/-1">Anthropic API key<input id="ckey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-..." value="${esc(c.key)}" ${inClaude?"disabled":""}></label>
 <label class="f">Model<select id="cmodel">${MODELS.map(([v,l])=>`<option value="${v}" ${c.model===v?"selected":""}>${esc(l)}</option>`).join("")}</select></label>
 <label class="f">API base URL<input id="cbase" value="${esc(c.base)}" spellcheck="false"></label></div>
 <label class="check"><input type="checkbox" id="cremember" ${c.remember?"checked":""}> Remember the key on this device</label>
 <p class="hint">The key goes straight from this browser to the Anthropic API and is kept in this browser only${c.remember?"":" until the tab closes"}. Anyone using this browser profile can read it. For a page other people use, run server.mjs so the key stays on the server.</p>
 <div class="arow"><button class="btn primary" id="csave">Save</button><button class="btn" id="ctest">Save and test</button><span class="hint" id="cmsg"></span></div>
 <details class="steps" open><summary>The agents and their tools</summary><table><tbody><tr><td><b>Orchestrator</b></td><td>Reads the project status and picks which agent works next, and what to tell it</td></tr>${Object.values(AG).map(a=>`<tr><td><b>${esc(a.label)}</b></td><td class="mono small">${esc(a.tools.join(", "))}</td></tr>`).join("")}</tbody></table></details>
 </div></div>`;
 document.body.appendChild(dlg);const close=()=>{dlg.remove();render()};$("#connx").onclick=close;dlg.addEventListener("keydown",e=>{if(e.key==="Escape")close()});dlg.addEventListener("click",e=>{if(e.target===dlg)close()});
 const take=()=>{c.pref=(dlg.querySelector("input[name=pref]:checked")||{}).value||"auto";c.key=$("#ckey").value.trim();c.model=$("#cmodel").value;c.base=$("#cbase").value.trim()||"https://api.anthropic.com";c.remember=$("#cremember").checked;saveConn();pickMode()};
 $("#csave").onclick=()=>{take();$("#cmsg").textContent=A.mode?`Connected: ${agentStatus()}.`:"Not connected: add a key or pick an available option.";renderShell()};
 $("#ctest").onclick=async()=>{take();if(!A.mode){$("#cmsg").textContent="Nothing to test: add a key or pick an available option.";return}$("#cmsg").textContent="Testing";
  try{const t=await callModel({system:"Reply with exactly: ok",prompt:"Connection test. Reply with exactly: ok",signal:new AbortController().signal});$("#cmsg").textContent=/ok/i.test(t)?`Works: ${agentStatus()}.`:`Reached the model, unexpected reply: ${t.slice(0,60)}`}catch(e){$("#cmsg").textContent=agentError(e)}};
 setTimeout(()=>{const f=dlg.querySelector("#ckey:not([disabled])")||dlg.querySelector("button");f&&f.focus()},0)}

/* ---------- release archive storage: Claude artifact db, the self hosted server, or this browser ---------- */
function initStore(pack,valid){const LS=pack==="hydraulic"?"audecy-hyd-releases":`audecy-${pack}-releases`,norm=x=>({...H_DEFAULTS,...x,live:true,year:Number(x.year)||2026,title:String(x.title||x.id)}),
 dl={save:async({filename,data})=>{const type=/\.svg$/.test(filename)?"image/svg+xml":/\.csv$/.test(filename)?"text/csv":/\.json$/.test(filename)?"application/json":"text/plain";const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}};
 const local=()=>{let list=[];try{list=JSON.parse(localStorage.getItem(LS)||"[]")}catch(e){}S.live=list.filter(x=>x&&valid(x)).map(norm);
  S.db={collection:()=>({doc:id=>({set:async rec=>{let l=[];try{l=JSON.parse(localStorage.getItem(LS)||"[]")}catch(e){}l=l.filter(x=>x.id!==id);l.push(rec);try{localStorage.setItem(LS,JSON.stringify(l))}catch(e){throw{code:"unavailable"}}S.live=l.filter(valid).map(norm);recompute()}})})};
  S.downloads=dl;S.localStore=true;S.storeKind="this browser";recompute();render()};
 const server=async()=>{loadConn();const r=await fetch(apiUrl(`api/releases/${pack}`),{cache:"no-store",headers:serverHeaders()});if(!r.ok)throw 0;const l=await r.json();if(!Array.isArray(l))throw 0;S.live=l.filter(valid).map(norm);
  S.db={collection:()=>({doc:id=>({set:async rec=>{const p=await fetch(apiUrl(`api/releases/${pack}`),{method:"POST",headers:serverHeaders({"content-type":"application/json"}),body:JSON.stringify(rec)});if(!p.ok)throw{code:"unavailable"};const n=await p.json();S.live=n.filter(valid).map(norm);recompute()}})})};
  S.downloads=dl;S.localStore=false;S.storeKind="the server";recompute();render()};
 (async()=>{try{if(!window.claude||!window.claude.use){try{await server()}catch(e){local()}return}const db=await claude.use("db");S.db=db||null;const d=await claude.use("downloads");S.downloads=d||null;S.storeKind="this artifact";
  if(db){let first=true;const t=setTimeout(()=>{log("The release archive cannot be reached yet.");renderShell()},10000);
   db.collection("releases").onSnapshot(snap=>{clearTimeout(t);S.live=snap.docs.map(d=>norm({...d.data(),id:String(d.id)})).filter(valid);recompute();if(first||S.gate!=="intake"){first=false;render()}else renderShell()},e=>{clearTimeout(t);log("The release archive is not available in this view.");renderShell()})}
  render()}catch(e){local()}})()}

document.addEventListener("click",e=>{if(e.target.id==="startagents")runOrchestrated();if(e.target.id==="connopen")openConn()});
