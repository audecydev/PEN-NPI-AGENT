/* ============ Audecy pen NPI engine (industry pack: writing instruments) ============
   Same interface as the hydraulic engine so the shared agent core and interface run on it:
   geometry, rules, search, COMPONENTS, PN, decideParts, processPlan, loadCheck, costing,
   fmea, inspectionChars, controlPlan, ap, runAll, buildArchive.                          */
const r1=x=>Math.round(x*10)/10,r2=x=>Math.round(x*100)/100,r0=Math.round,up05=x=>Math.ceil((x-1e-9)/.05)*.05;
const H_DEFAULTS={customer:"OPEN",mech:"click",system:"ball",refill:"G2",tip:"0.7",color:"Blue",mat:"alu",finish:"anodise",barrelLen:104,od:0,write:1200,click:10000,drop:1.5,tempMax:50,tempMin:0,clip:!0,brand:"none",brandLen:40,grip:"none",child:!1,upsideDown:!1,market:"IN",vol:5e4,cost:0};
const H_LABELS={customer:"Customer",mech:"Mechanism",system:"Ink system",refill:"Refill format",tip:"Tip",color:"Ink colour",mat:"Barrel material",finish:"Finish",barrelLen:"Barrel length mm",od:"Outer diameter mm",write:"Writing length m",click:"Actuation life",drop:"Drop height m",tempMax:"Max temp C",tempMin:"Min temp C",clip:"Clip",brand:"Branding",brandLen:"Logo length mm",grip:"Grip",child:"Children's product",upsideDown:"Writes upside down",market:"Market",vol:"Volume a month",cost:"Target cost Rs"};
const TIP_DIA={D1:2.35,G2:2.45,A2:2.3,C1:2.3,RB:2.6,PR:2.45,"INT-S":0,"INT-L":0};
const INK_TEMP={ball:[-10,60],hybrid:[-5,50],gel:[5,40],roller:[5,40],fountain:[0,45]};
const PROCESS_OF=m=>MATS[m].metal?(m==="bra"?"turned":"tube"):"moulded";

/* ---------- geometry ---------- */
function geometry(s){const rf=REFILLS[s.refill]||REFILLS.G2,mc=MECHS[s.mech]||MECHS.click,m=MATS[s.mat]||MATS.alu,D=s.dims||{};
 const rb=s.mech==="multi"?9.6:s.mech==="capless"?9:Math.round(Math.max(rf.dia+1,4.2)*10)/10;
 const wallReq=up05(Math.max(.4,m.base+m.k*(s.drop-1))),odMin=r2(rb+2*wallReq);
 const od=r2(D.od??(s.od>0?s.od:Math.max(odMin,8))),bore=D.bore??(od>=odMin?r2(od-2*wallReq):rb),wall=r2((od-bore)/2);
 const nose=D.noseLength??22,section=s.system==="fountain"?26:0;
 const need=Math.ceil(rf.len+section+2+mc.stack-nose),barrelLen=D.barrelLength??s.barrelLen;
 const free=r1(barrelLen+nose-(rf.len+section+2+mc.stack));
 const capLen=mc.capped?(D.capLength??Math.max(42,r0(nose+22))):0,rear=mc.rear;
 const overall=r1(barrelLen+nose+rear+(mc.capped?4:0));
 const cap=s.system==="fountain"?(rf.maxWrite&&rf.maxWrite.fountain)||0:(rf.maxWrite&&rf.maxWrite[s.system])||0;
 const travel=s.mech==="click"||s.mech==="multi"||s.mech==="capless"?(D.travel??(s.mech==="capless"?14:6)):0;
 return{bore,refillBore:rb,odMin,wall,wallReq,od,nose,section,minBarrel:need,barrelLen,free,capLen,rear,overall,writeCap:cap,tipDia:TIP_DIA[s.refill]||2.4,travel,process:PROCESS_OF(s.mat),refillLen:rf.len,refillDia:rf.dia}}

/* ---------- rules ---------- */
function rules(s,g,extra){const out=[],add=(code,severity,field,message,fix)=>out.push({code,severity,field,message,fix});const rf=REFILLS[s.refill],m=MATS[s.mat],sy=SYSTEMS[s.system];
 if(!rf.systems.includes(s.system)&&!(s.system==="fountain"&&/^INT/.test(s.refill)))add("P01","block","refill",`A ${rf.label} refill does not take ${sy.label.toLowerCase()} ink.`,`Use ${Object.entries(REFILLS).filter(([k,v])=>v.systems.includes(s.system)).map(([k])=>k).join(" or ")||"a matching refill"}.`);
 if(s.system==="fountain"&&!["capped","magnetic","capless"].includes(s.mech))add("P02","block","mech",`A fountain nib needs a cap or a retractable nib, not a ${MECHS[s.mech].label.toLowerCase()} mechanism.`,"Use a capped pen or the retractable nib mechanism.");
 if(s.system==="fountain"&&!/^INT/.test(s.refill))add("P02","block","refill","A fountain nib needs an ink cartridge, not a ballpoint refill.","Use the long international cartridge.");
 if(!sy.tips.includes(s.tip))add("P03","block","tip",`${s.tip} is not offered for ${sy.label.toLowerCase()} ink.`,`Offered tips: ${sy.tips.join(", ")}.`);
 if(s.od>0&&s.od<g.odMin)add("P04","block","od",`A ${s.od} mm barrel cannot hold a ${g.refillDia} mm refill with the ${g.wallReq} mm wall this material needs at ${s.drop} m drop.`,`Use at least ${g.odMin} mm.`);
 if(g.barrelLen<g.minBarrel)add("P05","block","barrelLen",`A ${g.barrelLen} mm barrel cannot hold the ${g.refillLen} mm refill and the ${MECHS[s.mech].label.toLowerCase()} stack.`,`Use at least ${g.minBarrel} mm.`);
 if(g.writeCap&&s.write>g.writeCap)add("P06","block","write",`A ${rf.label} refill writes about ${g.writeCap} m with ${sy.label.toLowerCase()} ink; ${s.write} m is asked.`,"Use a larger refill or lower the writing length.");
 else if(g.free>15&&g.barrelLen>=g.minBarrel)add("P07","warn","refill",`The refill sits ${g.free} mm short of the barrel; it needs an extender or a spacer.`,"Add a refill extender, or shorten the barrel.");
 if(s.refill==="C1"&&s.mech==="click")add("P08","block","refill","A screw in C1 refill does not suit a click mechanism.","Use a G2 refill, or a twist mechanism.");
 if(["roller","gel"].includes(s.system)&&["click","multi"].includes(s.mech))add("P09","warn","mech","Liquid ink in a retractable pen can dry at the tip.","Add a tip seal, or tell the customer the shelf life.");
 if(s.mech==="multi")add("P10","info","mech",`Four D1 refills need a ${g.bore} mm bore and a longer mechanism stack.`);
 if(s.system==="fountain")add("P11","info","system","A fountain pen adds a section, feed and nib unit to the design.");
 if(s.upsideDown&&s.refill!=="PR")add("P12","block","refill","Only a pressurised refill writes upside down.","Use the PR pressurised refill.");
 if(s.refill==="PR")add("P12","info","refill","The pressurised refill is a proprietary part with one source.");
 const it=s.refill==="PR"?[-30,120]:INK_TEMP[s.system];if(s.tempMin<it[0]||s.tempMax>it[1])add("P13","warn","tempMax",`${sy.label} ink is rated ${it[0]} to ${it[1]} C; ${s.tempMin} to ${s.tempMax} C is asked.`,s.tempMin<it[0]?"A pressurised refill covers low temperatures.":"Check the ink with the refill supplier.");
 if(!m.finishes.includes(s.finish))add("P20","block","finish",`${m.label} cannot be ${(FINISHES[s.finish]||s.finish).toLowerCase()}.`,`Finishes for ${m.label.toLowerCase()}: ${m.finishes.map(f=>FINISHES[f].toLowerCase()).join(", ")}.`);
 if(s.brand!=="none"&&s.brandLen>g.barrelLen-30)add("P21","block","brandLen",`A ${s.brandLen} mm mark does not fit on a ${g.barrelLen} mm barrel next to the clip and grip.`,`Keep the mark to ${g.barrelLen-30} mm.`);
 if(s.brand==="laser"&&!m.metal)add("P22","info","brand",`${m.label} needs a laser additive in the resin for a visible mark.`);
 if(s.mat==="rpet"&&s.drop>1.2)add("P23","warn","drop",`Recycled PET at ${s.drop} m drop needs a material trial.`,"Run a drop trial on rPET before the tool is cut.");
 if(s.mat==="bra"&&s.market!=="IN")add("P24","warn","mat",`Free cutting brass contains lead, restricted for ${MARKETS[s.market]}.`,"Use a lead free brass, or another material.");
 if(s.child&&s.mech==="magnetic")add("P25","block","mech","A loose magnet is not allowed in a children's product.","Use a ventilated push cap.");
 else if(s.child&&MECHS[s.mech].capped)add("P25","info","child","A children's pen needs a ventilated cap and the ISO 11540 air flow check.");
 if(s.child&&m.metal)add("P26","warn","mat","Metal barrels on children's pens need small part and edge checks.","Prefer a moulded barrel.");
 if(!m.metal&&s.vol<5000)add("P30","warn","vol",`A moulding tool does not pay back at ${s.vol.toLocaleString("en-IN")} a month.`,"Use a family tool, an existing tool, or a metal tube.");
 if(m.metal&&s.mat!=="bra"&&s.vol>=100000)add("P31","info","vol",`At ${s.vol.toLocaleString("en-IN")} a month the barrel moves to deep drawing.`);
 if(["click","multi","capless"].includes(s.mech)&&s.click>20000)add("P41","warn","click",`${s.click.toLocaleString("en-IN")} clicks is above the standard cam and spring life of 20,000.`,"Specify the premium cam and spring.");
 if(s.grip==="knurl"&&!m.metal)add("P42","block","grip","Knurling needs a metal barrel.","Use a moulded texture or a rubber grip.");
 if(s.grip==="rubber")add("P42","info","grip","A rubber grip needs a two shot moulding or a sleeve.");
 if(extra&&extra.load){const over=extra.load.filter(l=>l.pct>100).sort((a,b)=>b.pct-a.pct);if(over.length)add("P32","warn","vol",`At ${s.vol.toLocaleString("en-IN")} a month ${over.length===1?"one machine is":over.length+" machines are"} over capacity: ${over.slice(0,4).map(l=>`${l.id} ${l.pct} percent`).join(", ")}.`,"Add a shift, a second machine, or phase the ramp up.")}
 if(extra&&extra.cost&&s.cost>0&&extra.cost.price>s.cost)add("P33","warn","cost",`Estimated cost Rs ${extra.cost.price} is above the Rs ${s.cost} target.`,"Review with commercial.");
 return out}

/* ---------- archive ---------- */
function buildArchive(){return PEN_ARCHIVE.map(r=>({...r,status:r.status==="released"?"Released":r.status==="ppap_failed"?"PPAP failed":r.status==="obsolete"?"Obsolete":r.status==="superseded"?"Obsolete":r.status==="on_hold"?"On hold":r.status,exclusive:r.customer!=="OPEN"?1:0,toolScrapped:r.tooling==="scrapped"?1:0,otherPlant:r.tooling==="other_plant"?1:0,refillGone:r.refillSupply==="discontinued"?1:0,lesson:(r.failures&&r.failures[0]&&r.failures[0].mode)||null}))}
const MODE_TEXT={drop_crack:"Barrel cracked in the drop test",cam_wear:"Click cam wore out early",thread_gall:"Threads galled on assembly",dry_out:"Ink dried at the tip",seal_leak:"Cap seal leaked",clip_fatigue:"Clip fatigued and broke",finish_peel:"Finish peeled",spring_set:"Click spring took a set",other:"Field issue"};
const MODE_FIX={drop_crack:"Wall set from the drop height; drop test on first off tools.",cam_wear:"Glass filled cam material and a life test on every new cam.",thread_gall:"Thread lubricant and a dissimilar material pair on metal threads.",dry_out:"Tip seal or cap seal checked with a 30 day open test.",seal_leak:"Cap seal interference checked on the gauge every shift.",clip_fatigue:"Clip stress kept below the fatigue limit; spring temper strip.",finish_peel:"Cross hatch adhesion test on every batch.",spring_set:"Spring stress kept below 40 percent of tensile for long life.",other:"Reviewed case by case."};
const lessonWhen={drop_crack:s=>s.drop>=1.2,cam_wear:s=>["click","multi"].includes(s.mech),thread_gall:s=>MATS[s.mat].metal,dry_out:s=>["gel","roller","fountain"].includes(s.system),seal_leak:s=>MECHS[s.mech].capped,clip_fatigue:s=>s.clip,finish_peel:s=>["lacquer","pvd","chrome"].includes(s.finish),spring_set:s=>["click","multi"].includes(s.mech),other:()=>false};
const CMP=[
 {k:"mech",w:3,label:"Mechanism",f:(s,r)=>s.mech===r.mech?1:0,show:v=>MECHS[v]?MECHS[v].label:v},
 {k:"refill",w:3,label:"Refill",f:(s,r)=>s.refill===r.refill?1:0,show:v=>REFILLS[v]?REFILLS[v].label:v},
 {k:"system",w:2.5,label:"Ink",f:(s,r)=>s.system===r.system?1:0,show:v=>SYSTEMS[v]?SYSTEMS[v].label:v},
 {k:"tip",w:1,label:"Tip",f:(s,r)=>s.tip===r.tip?1:0,show:v=>v},
 {k:"mat",w:2,label:"Material",f:(s,r)=>s.mat===r.mat?1:0,show:v=>MATS[v]?MATS[v].label:v},
 {k:"finish",w:1,label:"Finish",f:(s,r)=>s.finish===r.finish?1:0,show:v=>FINISHES[v]||v},
 {k:"barrelLen",w:1.5,label:"Barrel length",f:(s,r)=>Math.abs(s.barrelLen-r.barrelLen)<=1?1:Math.max(0,1-Math.abs(s.barrelLen-r.barrelLen)/s.barrelLen*5),show:v=>`${v} mm`},
 {k:"od",w:1,label:"Outer diameter",f:(s,r,g)=>Math.abs(g.od-r.od)<=.1?1:Math.max(0,1-Math.abs(g.od-r.od)/g.od*8),show:v=>`${v} mm`,req:(s,g)=>g.od},
 {k:"clip",w:.5,label:"Clip",f:(s,r)=>!!s.clip===!!r.clip?1:0,show:v=>v?"Yes":"No"},
 {k:"brand",w:.5,label:"Branding",f:(s,r)=>s.brand===r.brand?1:0,show:v=>BRANDS[v]||v},
 {k:"grip",w:.5,label:"Grip",f:(s,r)=>s.grip===r.grip?1:0,show:v=>GRIPS[v]||v},
 {k:"write",w:1,label:"Proven writing length",f:(s,r)=>r.proven.write>=s.write?1:Math.max(0,r.proven.write/s.write),show:v=>`${v} m`,val:r=>r.proven.write},
 {k:"click",w:1,label:"Proven click life",f:(s,r)=>!["click","multi","capless"].includes(s.mech)||r.proven.click>=s.click?1:Math.max(0,r.proven.click/s.click),show:v=>`${v}`,val:r=>r.proven.click},
 {k:"drop",w:1.5,label:"Proven drop height",f:(s,r)=>r.proven.drop>=s.drop?1:0,show:v=>`${v} m`,val:r=>r.proven.drop},
 {k:"temp",w:1,label:"Proven temperature range",f:(s,r)=>r.proven.tempMin<=s.tempMin&&r.proven.tempMax>=s.tempMax?1:0,show:v=>v,req:s=>`${s.tempMin} to ${s.tempMax} C`,val:r=>`${r.proven.tempMin} to ${r.proven.tempMax} C`},
 {k:"vent",w:1,label:"Ventilated cap",f:(s,r)=>!s.child||!MECHS[s.mech].capped||r.ventedCap?1:0,show:v=>v?"Yes":"No",req:s=>!!s.child,val:r=>!!r.ventedCap}];
function search(s,g,archive){const W=CMP.reduce((a,c)=>a+c.w,0),scored=[];
 for(const r of archive){if(r.status==="Obsolete"||r.status==="On hold")continue;let tot=0;const rows=CMP.map(c=>{const sim=c.f(s,r,g);tot+=sim*c.w;return{key:c.k,label:c.label,req:c.show(c.req?c.req(s,g):s[c.k]),val:c.show(c.val?c.val(r):r[c.k]),sim,ok:sim>=.999}});scored.push({rec:r,score:tot/W,rows,gaps:rows.filter(x=>!x.ok)})}
 scored.sort((a,b)=>b.score-a.score||b.rec.year-a.rec.year);const excluded=[],matches=[];
 for(const m of scored){const why=m.rec.exclusive&&m.rec.customer!==s.customer?`Exclusive to ${m.rec.customer}. Cannot be offered to ${s.customer==="OPEN"?"another customer":s.customer}.`:m.rec.status==="PPAP failed"?`Failed PPAP${m.rec.lesson?` (${(MODE_TEXT[m.rec.lesson]||m.rec.lesson).toLowerCase()})`:""}. Not reusable; its lesson is applied.`:null;
  if(why){if(m.score>=.85&&excluded.length<6)excluded.push({...m,reason:why})}else if(matches.length<40)matches.push(m)}
 const best=matches[0],core=best&&best.rec.mech===s.mech&&best.rec.refill===s.refill&&best.rec.mat===s.mat,verdict=best&&best.gaps.length===0?"reuse":core&&best.score>=.6?"mix":"new";
 const lessons=[];for(const [mode,when] of Object.entries(lessonWhen)){if(!when(s))continue;const src=archive.filter(r=>(r.failures||[]).some(f=>f.mode===mode)&&(r.mat===s.mat||r.mech===s.mech)).sort((a,b)=>b.year-a.year)[0];if(src){const f=src.failures.find(f=>f.mode===mode);lessons.push({mode:MODE_TEXT[mode],recId:src.id,year:src.year,text:f.note||MODE_TEXT[mode],effect:MODE_FIX[mode]})}}
 return{scanned:archive.length,matches,excluded,best,verdict,lessons}}

/* ---------- parts ---------- */
const odKey=v=>String(Math.round(v*10)/10);
const COMPONENTS=[
 {key:"barrel",name:"Barrel",lenKey:"barrelLen"},{key:"nose",name:"Nose cone"},
 {key:"cap",name:"Cap",skip:s=>!MECHS[s.mech].capped},{key:"plunger",name:"Push button and cam",skip:s=>!["click","multi","capless"].includes(s.mech)},
 {key:"knob",name:"Twist knob",skip:s=>s.mech!=="twist"},{key:"clip",name:"Clip",skip:s=>!s.clip},
 {key:"spring",name:"Click spring",skip:s=>!["click","multi","capless"].includes(s.mech)},{key:"grip",name:"Grip sleeve",skip:s=>s.grip!=="rubber"},
 {key:"refill",name:"Refill",bought:1},{key:"nib",name:"Section, feed and nib",bought:1,skip:s=>s.system!=="fountain"},{key:"magnet",name:"Cap magnets",bought:1,skip:s=>s.mech!=="magnetic"}];
const PN={barrel:s=>`BR-${s.mat}-${odKey(s.od||geometry(s).od)}-${s.mech}`,nose:s=>`NS-${s.mat}-${odKey(s.od||geometry(s).od)}-${s.refill}`,cap:s=>`CP-${s.mat}-${odKey(s.od||geometry(s).od)}${s.child||s.ventedCap?"-V":""}`,plunger:s=>`PB-${s.mech}-${s.refill}`,knob:s=>`TK-${s.mat}-${odKey(s.od||geometry(s).od)}`,clip:s=>`CL-${MATS[s.mat].metal?"M":"P"}-${odKey(s.od||geometry(s).od)}`,spring:s=>`SP-${s.refill}-${s.mech}`,grip:s=>`GR-${odKey(s.od||geometry(s).od)}`,refill:s=>`RF-${s.refill}-${s.system}-${s.tip}`};
const recSpec=r=>({...H_DEFAULTS,...r,barrelLen:r.barrelLen,od:r.od,child:!!r.ventedCap});
function decideParts(s,g,srch,choice,archive){const recs=archive.filter(r=>r.status==="Released"&&!(r.exclusive&&r.customer!==s.customer)),best=srch.best,parts=[];
 for(const c of COMPONENTS){if(c.skip&&c.skip(s))continue;if(c.key==="nib"){parts.push({...c,dec:"Bought out",pn:"Steel nib, feed, section",src:null,why:"Bought from the nib supplier"});continue}
  if(c.key==="magnet"){parts.push({...c,dec:"Bought out",pn:"NdFeB 4 x 2 mm",src:null,why:"Catalogue magnets"});continue}
  const pn=PN[c.key](s);let dec,src=null,why;
  if(choice==="new"&&!c.bought){dec="New";why="New design chosen"}
  else{const same=(choice!=="new"&&best&&PN[c.key](recSpec(best.rec))===pn)?best.rec:recs.filter(r=>PN[c.key](recSpec(r))===pn).sort((a,b)=>b.year-a.year)[0];
   if(same){src=same.id;const lenDiff=c.lenKey&&same[c.lenKey]!==s[c.lenKey];dec=lenDiff?"Modify":"Carry over";why=lenDiff?`Same section as ${same.id}, cut to ${s[c.lenKey]} mm instead of ${same[c.lenKey]} mm`:`Same part as in ${same.id}`;
    if(c.key==="refill"&&same.refillGone){dec="Carry over, second source";why=`Same refill as ${same.id}, but its supplier is discontinued.`}
    if(["barrel","nose","cap","knob"].includes(c.key)&&same.toolScrapped){dec="Carry over, rebuild tool";why=`Proven design from ${same.id}, but its tool was scrapped.`}
    if(["barrel","nose","cap","knob"].includes(c.key)&&same.otherPlant){why+=" Tool sits at another plant."}}
   else{dec=c.bought?"Bought out":"New";why=c.bought?"Catalogue refill from the supplier":"No released part with this section"}}
  parts.push({...c,pn,dec,src,why})}
 return{parts,reusePct:r0(parts.filter(p=>p.dec!=="New").length/parts.length*100)}}

/* ---------- plant (sample model) ---------- */
const MACHINES=[
 {id:"IM-01",name:"Injection moulding 120 t, 4 cavity",free:500,rate:1100},{id:"IM-02",name:"Injection moulding 80 t, 8 cavity",free:500,rate:900},
 {id:"TC-01",name:"Tube cut and deburr",free:450,rate:500},{id:"DD-01",name:"Deep drawing press line",free:400,rate:1600},
 {id:"CNC-01",name:"Sliding head CNC lathes, 3 machines",free:1300,rate:1300,metalOnly:1},{id:"AN-01",name:"Anodising line",free:0,rate:0,vendor:1},
 {id:"VN-PVD",name:"PVD coating vendor",free:0,rate:0,vendor:1},{id:"VN-CR",name:"Chrome plating vendor",free:0,rate:0,vendor:1},
 {id:"LQ-01",name:"Lacquer booth",free:400,rate:700},{id:"BR-01",name:"Brushing and bead blast cell",free:400,rate:650},
 {id:"LM-01",name:"Fibre laser marker",free:480,rate:600},{id:"PP-01",name:"Pad printer",free:480,rate:450},
 {id:"CS-01",name:"Clip stamping press",free:450,rate:800},{id:"SC-01",name:"Spring coiler",free:450,rate:500},
 {id:"AS-01",name:"Semi automatic assembly line",free:480,rate:650},{id:"QA-01",name:"Writing, click and drop test lab",free:300,rate:500}];
const MX=Object.fromEntries(MACHINES.map(m=>[m.id,m]));
function processPlan(s,g){const ops=[],add=(op,name,mc,min,note)=>ops.push({op,name,mc,min:Math.round(min*1000)/1000,note:note||""}),m=MATS[s.mat],hv=s.vol>=100000;
 if(!m.metal){add(10,"Mould barrel",hv?"IM-02":"IM-01",hv?.05:.09);add(20,"Mould nose cone","IM-02",.04);if(MECHS[s.mech].capped)add(30,"Mould cap","IM-01",.08);}
 else if(s.mat==="bra"){add(10,"Turn barrel from brass bar","CNC-01",.9);add(20,"Turn nose cone","CNC-01",.6);if(MECHS[s.mech].capped)add(30,"Turn cap","CNC-01",.8)}
 else{add(10,hv?"Deep draw barrel":"Cut and deburr drawn tube",hv?"DD-01":"TC-01",hv?.05:.15,hv?"Deep draw tooling":"");add(20,"Turn nose cone","CNC-01",.55);if(MECHS[s.mech].capped)add(30,hv?"Deep draw cap":"Cut cap tube",hv?"DD-01":"TC-01",hv?.05:.15)}
 if(["click","multi","capless"].includes(s.mech)){add(40,"Mould push button and cam","IM-02",.04);add(45,"Coil click spring","SC-01",.02)}
 if(s.clip)add(50,MATS[s.mat].metal?"Stamp clip":"Mould clip",MATS[s.mat].metal?"CS-01":"IM-02",.02);
 const fin={anodise:"AN-01",pvd:"VN-PVD",chrome:"VN-CR",lacquer:"LQ-01",brushed:"BR-01",bead:"BR-01"}[s.finish];if(fin)add(60,`Finish: ${FINISHES[s.finish].toLowerCase()}`,fin,MX[fin].vendor?0:.06,MX[fin].vendor?"Vendor":"");
 if(s.brand!=="none")add(70,s.brand==="laser"?"Laser mark":"Pad print",s.brand==="laser"?"LM-01":"PP-01",.05);
 if(s.grip==="rubber")add(75,"Fit grip sleeve","AS-01",.03);
 add(80,"Assemble refill, spring, mechanism, clip","AS-01",s.mech==="multi"?.25:.1);
 add(90,"Writing, click and drop tests, sampled","QA-01",.01,"Sampled per batch");
 return ops}
function loadCheck(ops,vol){const by={};for(const o of ops){if(!o.mc||MX[o.mc].vendor)continue;by[o.mc]=(by[o.mc]||0)+o.min*vol/60}return Object.entries(by).map(([id,h])=>({id,name:MX[id].name,hours:r1(h),free:MX[id].free,pct:r0(h/MX[id].free*100)}))}
const FINISH_COST={moulded:0,anodise:2.5,lacquer:1.5,pvd:9,chrome:4,brushed:1,bead:1.2};
function costing(s,g,ops,parts){const m=MATS[s.mat],vol=Math.PI/4*(g.od**2-g.bore**2)*g.barrelLen/1000,noseV=Math.PI/4*(g.od**2-g.tipDia**2)*g.nose*.6/1000,capV=g.capLen?Math.PI/4*((g.od+1.2)**2-(g.od+.1)**2)*g.capLen/1000:0;
 const grams=(vol+noseV+capV)*m.rho,matCost=r2(grams*m.rate),refill=SYSTEMS[s.system].cost+(s.refill==="PR"?18:0)+(s.system==="fountain"?22:0);
 const mat=[["Barrel, nose and cap material",matCost],["Refill",refill],["Spring, cam and clip",r2((["click","multi","capless"].includes(s.mech)?1.6:0)+(s.clip?(m.metal?1.5:.4):0))],["Grip and magnets",r2((s.grip==="rubber"?1.5:0)+(s.mech==="magnetic"?2.4:0))]];
 const machine=r2(ops.reduce((a,o)=>a+(o.mc&&!MX[o.mc].vendor?o.min/60*MX[o.mc].rate:0),0)+m.conv*.3),plating=FINISH_COST[s.finish]||0,paint=s.brand==="laser"?.8:s.brand==="pad"?.5:0;
 const direct=r2(mat.reduce((a,[,v])=>a+v,0)+machine+plating+paint+.5),over=r2(direct*.12),margin=r2((direct+over)*.15),price=r2(direct+over+margin);
 const capex=parts.filter(p=>p.dec==="New"&&!p.bought).reduce((a,p)=>a+(m.metal?(["barrel","cap"].includes(p.key)&&s.vol>=100000?600000:40000):(["barrel","nose","cap","plunger","clip","knob"].includes(p.key)?450000:60000)),0);
 return{mat,plating,machine,paint,outsourced:.5,direct,over,margin,price,capex,grams:r1(grams)}}

/* ---------- FMEA, inspection, control plan ---------- */
function ap(S,O,D){return S>=9&&(O>=4||D>=5)?"High":S>=7&&O>=5?"High":S*O*D>=120?"Medium":S>=7&&O>=4?"Medium":"Low"}
function fmea(s,g,srch){const rows=[],add=(item,mode,effect,S,cause,O,prev,det,D,action,source)=>rows.push({item,mode,effect,S,cause,O,prev,det,D,ap:ap(S,O,D),action:action||"None needed",source:source||"Engine"});
 add("Barrel","Barrel cracks in a drop","Pen breaks, sharp edge",7,"Wall below the drop need",g.wall<g.wallReq?6:2,`Wall ${g.wall} mm against ${g.wallReq} mm`,"Drop test on first off",4);
 add("Refill","Refill does not fit or wobbles","Pen does not write",6,"Bore or nose hole wrong",3,`Bore ${g.bore} mm for a ${g.refillDia} mm refill`,"Refill fit gauge",3);
 if(["click","multi","capless"].includes(s.mech))add("Mechanism","Click stops latching","Pen unusable",6,"Cam wear or spring set",s.click>20000?5:3,"Cam and spring life","Click life test per lot",4);
 if(MECHS[s.mech].capped)add("Cap","Cap falls off or is too tight","Ink dries, complaint",5,"Fit outside the window",3,"Cap fit gauge","Pull off force per lot",4);
 if(s.child)add("Cap","Child inhales the cap","Choking hazard",10,"No air path",2,"Vented cap to ISO 11540","Air flow test on every cavity",3,"Air flow check on every new cap tool");
 if(s.clip)add("Clip","Clip breaks","Customer complaint",4,"Clip stress above fatigue",3,"Clip stress check","Clip bend test per lot",4);
 add("Finish","Finish peels","Appearance complaint",4,"Poor adhesion",FINISH_COST[s.finish]>3?4:3,"Pre treatment","Cross hatch per batch",4);
 if(["gel","roller","fountain"].includes(s.system))add("Ink","Ink dries at the tip","Pen does not start",6,"No tip seal",4,"Tip seal or cap seal","30 day open test",5);
 for(const l of srch.lessons){const r=rows.find(x=>x.mode.toLowerCase().includes(l.mode.split(" ")[1]||"__"));if(r){r.action=l.effect;r.source=`Lesson ${l.recId}`;r.O=Math.max(2,r.O-1);r.ap=ap(r.S,r.O,r.D)}}
 return rows}
function inspectionChars(s,g){const C=[],add=(char,nom,tol,unit,cls,gauge,op)=>C.push({char,nom,tol,unit:unit||"mm",cls:cls||"",gauge,op});
 add("Overall length",g.overall,.5,"mm","SC","Vision station",80);add("Barrel outer diameter",g.od,.05,"mm","SC","Air gauge",10);add("Barrel bore",g.bore,.05,"mm","SC","Plug gauge",10);
 add("Nose tip hole",r2(g.tipDia+.15),.05,"mm","SC","Pin gauge",20);
 if(g.travel)add("Click travel",g.travel,.5,"mm","","Height gauge",80);if(["click","multi","capless"].includes(s.mech))add("Click force",3,1,"N","SC","Force gauge",80);
 if(MECHS[s.mech].capped)add("Cap pull off force",15,5,"N","SC","Force gauge",80);if(s.child)add("Cap air flow, ISO 11540","8 l/min or more",null,"","CC","Air flow rig",30);
 if(s.clip)add("Clip gap",.3,.15,"mm","","Feeler",50);add("Writes on the test machine","Continuous line",null,"","CC","Writing tester",90);
 if(s.brand!=="none")add("Logo position and contrast","As artwork",null,"","","Vision station",70);add("Finish adhesion","Cross hatch 0 to 1",null,"","","Cross hatch kit",60);
 return C}
function controlPlan(s,g,ops,chars){return chars.map(c=>{const o=ops.find(x=>x.op===c.op)||ops[ops.length-1],crit=c.cls==="CC",sc=c.cls==="SC";return{op:o.op,step:o.name,char:c.char,cls:c.cls||"",spec:typeof c.nom==="number"?(c.tol?`${c.nom} ± ${c.tol} ${c.unit}`:`${c.nom} ${c.unit}`):c.nom,method:c.gauge,sample:crit?"Every cavity, every shift":sc?"5 per hour":"5 per batch",freq:crit?"Every shift":sc?"Hourly":"Start of batch",control:crit?"Interlock, no release on fail":sc?"SPC chart":"Check sheet",react:crit?"Quarantine, inform quality head":"Stop, adjust, recheck last hour"}})}

function runAll(s,archive,choice){const g=geometry(s),srch=search(s,g,archive),pre=rules(s,g),blocked=pre.some(r=>r.severity==="block"),verdict=choice||srch.verdict,dp=decideParts(s,g,srch,verdict,archive),ops=processPlan(s,g),load=loadCheck(ops,s.vol),cost=costing(s,g,ops,dp.parts),rl=rules(s,g,{load,cost}),fm=fmea(s,g,srch),chars=inspectionChars(s,g),cp=controlPlan(s,g,ops,chars);
 return{s,g,search:srch,verdict,engineVerdict:srch.verdict,blocked,rules:rl,parts:dp.parts,reusePct:dp.reusePct,ops,load,cost,fmea:fm,chars,cp}}
if(typeof module!=="undefined")module.exports={geometry,rules,search,buildArchive,runAll,decideParts,processPlan,costing,H_DEFAULTS};
