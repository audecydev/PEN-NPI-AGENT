/* ============ Audecy hydraulic NPI engine (industry pack: hydraulic cylinders) ============ */
const STD_BORE=[25,32,40,50,63,80,100,125,140,160];
const COMMON_BORE=[55,60,70,90,110];
const STD_ROD=[12,14,16,18,20,22,25,28,32,36,40,45,50,56,63,70,80,90,100];
const TYPES={double:{label:"Double acting"},single:{label:"Single acting, spring or load return"},plunger:{label:"Single acting plunger"}};
const ENDS={sph:{label:"Eye with spherical bearing",pinned:1},bush:{label:"Plain eye with bush",pinned:1},clevis:{label:"Clevis",pinned:1},crosshole:{label:"Rod end with cross hole",pinned:1},thread:{label:"Male thread",pinned:0},crosstube:{label:"Cross tube",pinned:1},flange:{label:"Flange",pinned:0},trunnion:{label:"Trunnion",pinned:1}};
const ROD_ENDS=["sph","bush","clevis","crosshole","thread"],BASE_ENDS=["sph","bush","clevis","crosstube","flange","trunnion"];
const PORTS={"G1/4":{label:"G1/4",d:7},"G3/8":{label:"G3/8",d:10},"G1/2":{label:"G1/2",d:13},"G3/4":{label:"G3/4",d:18}};
const FINISH={chrome:{label:"Hard chrome 20 micron",salt:96,cost:1},ih_chrome:{label:"Induction hardened and chromed",salt:150,cost:1.5},nicr:{label:"Nickel plus chrome",salt:500,cost:1.9},nitro:{label:"Nitrocarburised (QPQ)",salt:240,cost:1.2}};
const SEALS={std:{label:"Standard PU and NBR",min:-30,max:100,cost:1},lowtemp:{label:"Low temperature compound",min:-45,max:90,cost:1.5},fkm:{label:"FKM high temperature",min:-20,max:200,cost:1.8}};
const CUSHION={none:"None",rod:"Rod end",base:"Base end",both:"Both ends"};
const PAINT={none:"Unpainted",primer:"Primer only",ral:"Primer and RAL top coat"};
const APPS={agri:"Agriculture",construction:"Construction",mhe:"Material handling",industrial:"Industrial",marine:"Marine and offshore",general:"General"};
const MARKETS={IN:"India",EU:"European Union",US:"United States"};
const CUSTOMERS=["OPEN","CUST-007","CUST-012","CUST-021","CUST-034"];
const APP_PRESSURE={agri:180,construction:250,mhe:160,industrial:160,marine:210,general:210};
const H_DEFAULTS={customer:"OPEN",type:"double",bore:50,rod:25,stroke:200,closed:0,od:0,pressure:210,load:0,pull:0,speed:100,rodEnd:"sph",baseEnd:"sph",pin:20,port:"G1/4",rodFinish:"chrome",seal:"std",tempMin:-20,tempMax:80,salt:96,cushion:"none",grease:!1,paint:"primer",app:"general",market:"IN",vol:500,cost:0,telescopic:!1};
const H_LABELS={customer:"Customer",type:"Cylinder type",bore:"Bore mm",rod:"Rod mm",stroke:"Stroke mm",closed:"Closed length mm",od:"Tube OD mm",pressure:"Working pressure bar",load:"Push load kN",pull:"Pull load kN",speed:"Rod speed mm/s",rodEnd:"Rod end",baseEnd:"Base end",pin:"Pin diameter mm",port:"Ports",rodFinish:"Rod finish",seal:"Seal compound",tempMin:"Min temp C",tempMax:"Max temp C",salt:"Salt spray h",cushion:"Cushioning",grease:"Grease nipples",paint:"Paint",app:"Application",market:"Market",vol:"Volume a month",cost:"Target price Rs"};
const ceilStd=(x,list)=>list.find(v=>v>=x-1e-9)??null;
const r1=x=>Math.round(x*10)/10,r0=Math.round;

/* ---------- Brief reader ---------- */
function hNorm(raw){
  let e=" "+String(raw||"").toLowerCase()+" ";
  e=e.replace(/[‒–—−]/g,"-").replace(/[ø⌀Ø]/g," dia ").replace(/°\s*/g," deg ").replace(/₹/g," rs ").replace(/×/g,"x");
  e=e.replace(/(\d),(?=\d)/g,"$1").replace(/([a-z])-(?=[a-z])/g,"$1 ");
  e=e.replace(/\bmillimet(?:re|er)s?\b/g,"mm").replace(/\bmet(?:re|er)s?\b/g,"m");
  e=e.replace(/(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?)\b/g,(m,n)=>`${r0(n*1e5)}`).replace(/(\d+(?:\.\d+)?)\s*(?:k|thousand)\b(?!\s*n)/g,(m,n)=>`${r0(n*1e3)}`);
  e=e.replace(/\bdeg(?:rees?)?\s*(?:c|celsius)\b/g," c ").replace(/\b(?:degrees?|celsius)\b/g," c ").replace(/\s+deg\s+/g," c ").replace(/(\d)\s*c\b/g,"$1 c");
  e=e.replace(/\bminus\s+(?=\d)/g,"-").replace(/(\d)\s*-\s*(?=\d)/g,"$1 to ").replace(/\s+/g," ");
  return e;
}
function hClauses(e){return e.split(/[,;.](?!\d)|\band\b(?=\s+(?:a|an|the)?\s*(?:rod|base|cap|bottom))/)}
function readHydBrief(raw){
  const e=hNorm(raw),x={},why={},has=re=>re.test(e),num=re=>{const m=e.match(re);return m?Number(m[1]):void 0};
  const set=(k,v,w)=>{if(v!==void 0&&v!==null&&!(typeof v==="number"&&isNaN(v))){x[k]=v;if(w)why[k]=w}};
  const cu=e.match(/\bcust(?:omer)?\s*-?\s*(?:no\.?|id|code)?\s*-?\s*0*(\d{1,3})\b/);if(cu){const id="CUST-"+cu[1].padStart(3,"0");if(CUSTOMERS.includes(id))set("customer",id)}
  if(has(/telescopic|multi stage|multistage/))set("telescopic",!0);
  if(has(/plunger|\bram\b/))set("type","plunger");else if(has(/single acting|\bsa\b|spring return|gravity return/))set("type","single");else if(has(/double acting|\bda\b|double action/))set("type","double");
  // bore x rod x stroke notation
  const trip=e.match(/(\d{2,3})\s*(?:mm)?\s*[x*\/]\s*(\d{2,3})\s*(?:mm)?\s*[x*\/]\s*(\d{2,4})\b/),pair=e.match(/(\d{2,3})\s*\/\s*(\d{2,3})\b/);
  if(trip){set("bore",+trip[1]);set("rod",+trip[2]);set("stroke",+trip[3])}else if(pair){set("bore",+pair[1]);set("rod",+pair[2])}
  set("bore",num(/(?:bore|tube id|cylinder dia(?:meter)?|piston dia(?:meter)?)\s*(?:dia(?:meter)?)?\s*(?:of|is|:|=)?\s*(\d{2,3})\b/)??num(/(\d{2,3})\s*(?:mm)?\s*(?:dia\s*)?bore\b/)??x.bore);
  set("rod",num(/(?:rod|plunger|ram)\s*(?:dia(?:meter)?)?\s*(?:of|is|:|=)?\s*(\d{2,3})\b(?!\s*(?:mm\s*)?(?:stroke|bar|closed))/)??num(/(\d{2,3})\s*(?:mm)?\s*(?:dia\s*)?(?:piston\s*)?(?:rod|plunger|ram)\b/)??x.rod);
  set("stroke",num(/stroke\s*(?:length)?\s*(?:of|is|:|=)?\s*(\d{2,4})/)??num(/(\d{2,4})\s*(?:mm)?\s*stroke/)??x.stroke);
  set("closed",num(/(?:closed|retracted|installation|installed|pin to pin|centre to centre|center to center)\s*(?:length|centres|centers|dimension)?\s*(?:of|is|:|=)?\s*(\d{2,4})/)??num(/(\d{2,4})\s*(?:mm)?\s*(?:closed|retracted|pin to pin)/));
  set("od",num(/(?:tube|barrel)\s*(?:od|outer dia(?:meter)?|outside dia(?:meter)?)\s*(?:of|is|:|=)?\s*(\d{2,3})/)??num(/(\d{2,3})\s*(?:mm)?\s*(?:tube|barrel)\s*od/));
  const mp=num(/(\d+(?:\.\d+)?)\s*mpa/),psi=num(/(\d{3,5})\s*psi/);set("pressure",num(/(\d{2,3})\s*bar\b/)??(mp?r0(mp*10):void 0)??(psi?r0(psi/14.5):void 0));
  const kn=re=>{const m=e.match(re);if(!m)return;let v=+m[1];const u=m[2];if(/^t/.test(u))v*=9.81;else if(u==="kg")v*=.00981;return r1(v)};
  set("pull",kn(/pull(?:ing)?\s*(?:force|load)?\s*(?:of|is|:|=)?\s*(\d+(?:\.\d+)?)\s*(kn|t|tons?|tonnes?|kg)\b/)??kn(/(\d+(?:\.\d+)?)\s*(kn|t|tons?|tonnes?|kg)\s*pull/));
  set("load",kn(/(?:push|lift|load|force|capacity)\w*\s*(?:force|load)?\s*(?:of|is|:|=)?\s*(\d+(?:\.\d+)?)\s*(kn|t|tons?|tonnes?|kg)\b/)??kn(/(\d+(?:\.\d+)?)\s*(kn|t|tons?|tonnes?)\b\s*(?:push|load|lift|force)?/));
  if(x.pull!==void 0&&x.load===x.pull&&!has(/push|lift/))delete x.load;
  const sp=e.match(/(\d+(?:\.\d+)?)\s*(mm\/s|mm per s(?:ec(?:ond)?)?|m\/s|m per s)/);if(sp)set("speed",r0(+sp[1]*(sp[2].startsWith("mm")?1:1e3)));
  else{const t=num(/(?:extend|extends|full stroke|stroke)\w*\s*(?:in|within)\s*(\d+(?:\.\d+)?)\s*s(?:ec(?:onds?)?)?\b/);if(t&&x.stroke)set("speed",r0(x.stroke/t),"from stroke and extend time")}
  // ends
  const endType=c=>/spherical|\bge\s*\d|rose joint|swivel bearing/.test(c)?"sph":/clevis|fork/.test(c)?"clevis":/cross tube|crosstube/.test(c)?"crosstube":/flange/.test(c)?"flange":/trunnion/.test(c)?"trunnion":/cross hole|crosshole/.test(c)?"crosshole":/thread|\bm\d{2}\b/.test(c)?"thread":/bush|plain eye|\beyes?\b/.test(c)?"bush":null;
  for(const c of hClauses(e)){const t=endType(c);if(!t)continue;const rodSide=/rod end|rod eye|rod side|on the rod|front|piston rod end/.test(c),baseSide=/base|cap end|bottom|rear|tube end|head end|at the tube/.test(c),both=/both|each end|two ends|eye to eye|ends/.test(c);
    if(both||(!rodSide&&!baseSide)){if(ROD_ENDS.includes(t)&&x.rodEnd===void 0)set("rodEnd",t);if(BASE_ENDS.includes(t)&&x.baseEnd===void 0)set("baseEnd",t)}
    else{if(rodSide&&ROD_ENDS.includes(t))set("rodEnd",t);if(baseSide&&BASE_ENDS.includes(t))set("baseEnd",t)}}
  set("pin",num(/\bge\s*(\d{2})/)??num(/(\d{2}(?:\.\d)?)\s*(?:mm)?\s*(?:dia\s*)?pins?\b/)??num(/pins?\s*(?:dia(?:meter)?)?\s*(?:of|is|:|=)?\s*(\d{2}(?:\.\d)?)/)??num(/(?:bearing|cross hole|eye bore)\s*(?:dia)?\s*(?:of|is|:|=)?\s*(\d{2}(?:\.\d)?)/)??num(/(\d{2}(?:\.\d)?)\s*(?:mm)?\s*(?:bearing|cross hole|eye)/));
  const pt=e.match(/\bg\s*(1\/4|3\/8|1\/2|3\/4)|(1\/4|3\/8|1\/2|3\/4)\s*(?:"|inch|in\b)?\s*bsp/);if(pt)set("port","G"+(pt[1]||pt[2]));
  if(has(/nickel|\bnicr\b|duplex/))set("rodFinish","nicr");else if(has(/induction hardened|induction/))set("rodFinish","ih_chrome");else if(has(/nitrocarb|\bqpq\b|nitrided|nitriding/))set("rodFinish","nitro");else if(has(/chrome|chromed/))set("rodFinish","chrome");
  if(has(/\bfkm\b|viton|high temp(?:erature)? seal/))set("seal","fkm");else if(has(/low temp(?:erature)? seal|arctic seal|low temperature compound/))set("seal","lowtemp");else if(has(/standard seal|\bnbr\b|standard pu/))set("seal","std");
  const rng=e.match(/(-?\d{1,3})\s*(?:c\s*)?to\s*(-?\d{1,3})\s*c\b/);
  if(rng){set("tempMin",+rng[1]);set("tempMax",+rng[2])}else{set("tempMax",num(/(?:up to|upto|max(?:imum)?|at|reach(?:es)?|near)\s*(?:temp\w*)?\s*(?:of)?\s*(\d{2,3})\s*c\b/)??num(/(\d{2,3})\s*c\s*(?:max|ambient|oil)/));set("tempMin",num(/(?:down to|as low as|min(?:imum)?)\s*(?:temp\w*)?\s*(?:of)?\s*(-\d{1,2})\s*c\b/)??num(/(-\d{1,2})\s*c\b/))}
  set("salt",num(/(\d{2,4})\s*(?:h|hrs?|hours)\s*(?:of\s*)?(?:nss|neutral salt|salt)/)??num(/salt spray\s*(?:test)?\s*(?:of|:|=)?\s*(\d{2,4})/));
  if(has(/no cushion|without cushion|uncushioned/))set("cushion","none");else if(has(/cushion\w*\s*(?:at|on)?\s*both|both ends? cushion|double cushion/))set("cushion","both");else if(has(/rod end cushion|cushion\w*\s*(?:at|on)?\s*(?:the)?\s*rod/))set("cushion","rod");else if(has(/base cushion|cap end cushion|cushion\w*\s*(?:at|on)?\s*(?:the)?\s*(?:base|cap)/))set("cushion","base");else if(has(/cushion/))set("cushion","both");
  if(has(/no grease|without grease|sealed for life/))set("grease",!1);else if(has(/grease/))set("grease",!0);
  if(has(/unpainted|no paint|not painted/))set("paint","none");else if(has(/\bral\b|painted|top coat|paint/))set("paint","ral");else if(has(/primer|primed/))set("paint","primer");
  if(has(/tractor|agri|farm|harvester|baler|plough|plow|sprayer|implement/))set("app","agri");else if(has(/excavator|loader|backhoe|construction|crane|dozer|grader|mining/))set("app","construction");else if(has(/forklift|lift truck|material handling|\bmhe\b|scissor lift|pallet/))set("app","mhe");else if(has(/marine|offshore|ship|vessel|port crane/))set("app","marine");else if(has(/industrial|press|machine tool|steel plant|furnace/))set("app","industrial");
  if(has(/\beurope|\beu\b|germany|france|italy|\bnetherlands|\buk\b/))set("market","EU");else if(has(/united states|\busa\b|\bus market|america/))set("market","US");else if(has(/\bindia\b|domestic/))set("market","IN");
  let v=num(/(\d{1,7})\s*(?:nos|pcs|pieces|cylinders|units|sets)?\s*(?:a|per|\/|every|each)\s*month/)??num(/(\d{1,7})\s*(?:nos|pcs|pieces|cylinders|units)?\s*monthly/);
  if(v===void 0){const y=num(/(\d{2,8})\s*(?:nos|pcs|pieces|cylinders|units)?\s*(?:a|per|\/|every|each)\s*(?:year|annum)/);if(y!==void 0)v=r0(y/12)}set("vol",v);
  set("cost",num(/(?:rs\.?|inr|rupees)\s*(\d{2,7})/)??num(/(\d{2,7})\s*(?:rs\b|inr\b|rupees)/)??num(/target (?:cost|price)\s*(?:of|is|:)?\s*(\d{2,7})/));
  return{values:x,notes:why};
}
const glandTorque=b=>Math.max(40,r0(5*b-50)),pistonTorque=r=>Math.max(30,r0(3.2*r+20));
const pushKN=(s)=>s.pressure/10*Math.PI/4*s.bore**2/1e3;
const pullKN=(s)=>s.type!=="double"?0:s.pressure/10*Math.PI/4*(s.bore**2-s.rod**2)/1e3;
const pinFor=b=>b<=32?16:b<=50?20:b<=63?25:b<=80?30:b<=100?40:50;
function deadParts(s){const pinned=ENDS[s.rodEnd].pinned,re=s.rodEnd==="thread"?.9*s.rod+10:s.rodEnd==="crosshole"?.75*s.pin+.25*s.rod+12:.75*s.pin+.25*s.rod+10;
  const gland=s.type==="plunger"?.8*s.bore+15:.6*s.bore+10,piston=s.type==="plunger"?6:.45*s.bore+8,cush=(s.cushion==="both"?2:s.cushion==="none"?0:1)*12,base=s.baseEnd==="flange"?.35*s.bore+18:s.baseEnd==="trunnion"?.5*s.bore+20:s.baseEnd==="crosstube"?.6*s.pin+.2*s.bore+12:.75*s.pin+.2*s.bore+12;
  const D=s.dims||{},RE=D.rodEndLength??re,GL=D.glandLength??gland,PI=D.pistonWidth??piston,BA=D.baseLength??base;
  return{rodEnd:r1(RE),gland:r1(GL),piston:r1(PI),cushion:cush,base:r1(BA),total:r0(RE+GL+PI+cush+BA),pinned,designed:Object.keys(D)}}
function wallReq(s){const sa=355/2.5;return r1(s.pressure/10*s.bore/(2*sa))}
function autoOD(s){const t=Math.max(wallReq(s),.125*s.bore+2.5);return Math.ceil((s.bore+2*t)/5)*5}
function buckling(s,g){const L=g.extended,I=Math.PI*s.rod**4/64,K=(ENDS[s.rodEnd].pinned&&ENDS[s.baseEnd].pinned)?1:(ENDS[s.rodEnd].pinned||ENDS[s.baseEnd].pinned)?.7:.5,F=Math.PI**2*206000*I/(K*L)**2/1e3,P=Math.max(s.load||0,s.type==="double"||s.type==="plunger"||s.type==="single"?pushKN(s):0);return{F:r1(F),K,P:r1(P),sf:r1(F/P)}}
function minRodFor(s,g,sf=3){for(const r of STD_ROD){if(r>=s.bore)break;const b=buckling({...s,rod:r},g);if(b.sf>=sf)return r}return null}
function minBoreFor(load,p){for(const b of [...STD_BORE,...COMMON_BORE].sort((a,c)=>a-c))if(p/10*Math.PI/4*b*b/1e3>=load*1.1)return b;return null}

function composeHyd(raw,manual){
  const r=readHydBrief(raw),ex=r.values,man=manual||{},s={...H_DEFAULTS,...ex,...man},assumed={},given=k=>k in ex||k in man;
  const A=(k,v,why)=>{if(!given(k)){s[k]=v;assumed[k]=why}};
  if(!given("pressure"))A("pressure",APP_PRESSURE[s.app]??210,s.app==="general"?"typical working pressure for mobile hydraulics":`typical working pressure for ${APPS[s.app].toLowerCase()}`);
  if(!given("type")&&s.pull===0&&given("rod")&&/plunger|ram/.test(hNorm(raw)))A("type","plunger","a plunger was named");
  if(!given("bore")){if(s.load>0){const b=minBoreFor(s.load,s.pressure);if(b)A("bore",b,`the smallest standard bore that pushes ${s.load} kN at ${s.pressure} bar with 10 percent margin`)}else A("bore",50,"no bore or load given, so the common 50 mm bore is used")}
  if(!given("pin"))A("pin",pinFor(s.bore),"the usual pin for this bore");
  if(!given("rodEnd")&&s.type==="plunger")A("rodEnd","crosshole","plunger cylinders usually end in a cross hole");
  if(!given("rod")){if(s.type==="plunger")A("rod",ceilStd(s.bore-5,STD_ROD)??s.bore-5,"a plunger runs close to the tube bore");else{const base=ceilStd(.5*s.bore,STD_ROD);s.rod=base;const g=geometry(s);const need=minRodFor(s,g);A("rod",Math.max(base,need||base),need&&need>base?"sized so the rod does not buckle at full push":"half the bore, the usual rod ratio")}}
  if(!given("seal")){if(s.tempMin<-30)A("seal","lowtemp","the minimum temperature is below what standard seals take");else if(s.tempMax>100)A("seal","fkm","the maximum temperature is above what standard seals take")}
  if(!given("salt")&&s.app==="marine")A("salt",500,"marine use is read as 500 h salt spray");
  if(!given("rodFinish")){if(s.salt>=400)A("rodFinish","nicr","only nickel plus chrome holds this salt spray rating");else if(s.app==="construction")A("rodFinish","ih_chrome","construction rods are induction hardened against dents")}
  if(!given("port")){const p=Object.keys(PORTS).find(k=>portVel({...s,port:k})<=8)||"G3/4";const base=s.bore<=50?"G1/4":s.bore<=80?"G3/8":s.bore<=100?"G1/2":"G3/4";const pick=Object.keys(PORTS).indexOf(p)>Object.keys(PORTS).indexOf(base)?p:base;A("port",pick,pick===base?"the usual port for this bore":"sized to keep oil speed in the port under 8 m/s")}
  if(!given("cushion")&&s.speed>300)A("cushion","both","above 300 mm/s the stroke ends need cushioning");
  if(!given("grease")&&(s.rodEnd==="sph"||s.baseEnd==="sph")&&["agri","construction"].includes(s.app))A("grease",!0,"spherical bearings in field use are greased");
  if(!given("paint")&&["agri","construction","marine"].includes(s.app))A("paint","ral","field equipment is top coated");
  if(!given("cost"))s.cost=0;
  for(const k of Object.keys(r.notes))if(!(k in man))assumed[k]=r.notes[k];
  return{spec:s,explicit:ex,assumed};
}
function portVel(s){const q=Math.PI/4*s.bore**2*s.speed,a=Math.PI/4*PORTS[s.port].d**2;return r1(q/a/1e3)}
function geometry(s){const d=deadParts(s),minClosed=d.total+s.stroke,closed=s.closed>0?s.closed:minClosed,extra=Math.max(0,closed-minClosed),extended=closed+s.stroke,od=s.od>0?s.od:autoOD(s),
  tubeLen=r0(s.stroke+d.piston+d.gland+d.cushion+extra+12),rodLen=r0(s.stroke+d.gland+d.piston+d.rodEnd+extra+(s.rodEnd==="thread"?s.rod:0)),wall=r1((od-s.bore)/2),
  port2=r1(d.base),port1=r1(d.base+tubeLen-d.gland-6),tol=r1(1+.002*closed),stol=s.stroke<=100?1:s.stroke<=250?1.5:2;
  const steel=7.85e-6,tubeKg=r1(Math.PI/4*(od**2-s.bore**2)*tubeLen*steel*100)/100,rodKg=r1(Math.PI/4*s.rod**2*rodLen*steel*100)/100;
  return{dead:d,minClosed,closed,extra,extended,od,tubeLen,rodLen,wall,wallReq:wallReq(s),port1,port2,tol,stol,tubeKg,rodKg,gTorque:glandTorque(s.bore),pTorque:pistonTorque(s.rod),testP:r0(s.pressure*1.5)}}

/* ---------- Plant (sample model from the NPI Engine; replace with Wipro data) ---------- */
const MACHINES=[
 {id:"BS-01",name:"Band saw",free:140,rate:450},
 {id:"TL-01",name:"CNC lathe, 1500 mm bed",free:120,rate:900,maxLen:1500},
 {id:"TL-02",name:"CNC lathe, 1000 mm bed",free:150,rate:850,maxLen:1000},
 {id:"SRB-01",name:"Skiving and roller burnishing",free:110,rate:1400,min:40,max:125},
 {id:"CG-01",name:"Centreless grinder",free:130,rate:1100,min:16,max:80},
 {id:"VN-CR",name:"Chrome plating vendor",free:0,rate:0,vendor:1},
 {id:"VMC-01",name:"Vertical machining centre",free:120,rate:1000},
 {id:"RW-01",name:"Robotic MIG weld cell",free:140,rate:1200},
 {id:"WS-01",name:"Washing machine",free:200,rate:400},
 {id:"HP-01",name:"Hydraulic press with force monitoring",free:150,rate:500,min:12,max:60},
 {id:"AS-01",name:"Assembly bench",free:170,rate:450},
 {id:"NR-01",name:"DC nutrunner",free:170,rate:500,min:40,max:220},
 {id:"TB-01",name:"Test bench, 315 bar",free:130,rate:900,max:315},
 {id:"PB-01",name:"Paint booth",free:160,rate:600},
 {id:"MK-01",name:"Dot peen marker",free:180,rate:350},
 {id:"FI-01",name:"Final inspection station",free:170,rate:500}];
const MX=Object.fromEntries(MACHINES.map(m=>[m.id,m]));
function processPlan(s,g){const ops=[],add=(op,name,mc,min,note)=>ops.push({op,name,mc,min:r1(min),note:note||""}),lathe=g.tubeLen>1500||g.rodLen>1500?null:g.tubeLen>1000||g.rodLen>1000?"TL-01":"TL-02";
  add(10,"Saw tube and rod bar","BS-01",1.5);
  add(20,"Turn tube ends and gland thread",lathe,2+g.tubeLen/400,lathe?"":"Longer than any lathe bed, outsource");
  const skive=s.bore>=40&&s.bore<=125;add(30,skive?"Skive and roller burnish bore":"Bought honed tube, check bore",skive?"SRB-01":"AS-01",skive?1+s.stroke/250:.5,skive?"":"Bore outside skiving range 40 to 125");
  add(40,"Turn rod, thread and undercut",lathe,2+g.rodLen/350);
  const grind=s.rod>=16&&s.rod<=80;add(50,grind?"Grind rod":"Bought ground and chromed bar, check",grind?"CG-01":"AS-01",grind?1+g.rodLen/300:.5,grind?"":"Rod outside grinder range 16 to 80");
  if(grind)add(60,`Plate rod, ${FINISH[s.rodFinish].label.toLowerCase()}`,"VN-CR",0,"Vendor");
  add(70,"Machine rod end and base","VMC-01",3.5+(s.baseEnd==="flange"||s.baseEnd==="trunnion"?2:0)+(s.cushion!=="none"?1.5:0));
  add(80,"Weld base and port bosses","RW-01",2.5+(s.baseEnd==="trunnion"?1.5:0));
  add(90,"Wash","WS-01",1);
  if(s.rodEnd==="sph"||s.baseEnd==="sph")add(100,"Press spherical bearings and circlips","HP-01",.8*((s.rodEnd==="sph")+(s.baseEnd==="sph")));
  add(110,"Assemble piston, gland and seals","AS-01",5+(s.cushion!=="none"?1:0));
  add(120,`Torque gland ${g.gTorque} Nm${s.type!=="plunger"?`, piston ${g.pTorque} Nm`:""}`,g.gTorque<=220?"NR-01":null,1,g.gTorque>220?"Gland torque above the 220 Nm nutrunner":"");
  add(130,`Pressure test at ${g.testP} bar`,g.testP<=315?"TB-01":null,3,g.testP>315?"Test pressure above the 315 bar bench":"");
  if(s.paint!=="none")add(140,s.paint==="ral"?"Prime and top coat":"Prime","PB-01",s.paint==="ral"?2.5:1.5);
  add(150,"Dot peen marking","MK-01",.5);
  add(160,"Final inspection, vision station","FI-01",1);
  return ops}
function loadCheck(ops,vol){const by={};for(const o of ops){if(!o.mc||MX[o.mc].vendor)continue;by[o.mc]=(by[o.mc]||0)+o.min*vol/60}return Object.entries(by).map(([id,h])=>({id,name:MX[id].name,hours:r1(h),free:MX[id].free,pct:r0(h/MX[id].free*100)}))}
function costing(s,g,ops,parts){const fac=FINISH[s.rodFinish].cost,seal=SEALS[s.seal].cost,boughtTube=!(s.bore>=40&&s.bore<=125),boughtRod=!(s.rod>=16&&s.rod<=80);
  const mat=[["Tube",r0(g.tubeKg*(boughtTube?165:110))],["Rod bar",r0(g.rodKg*(boughtRod?190*fac:95))],["Base and rod end",r0(260+3*s.bore+12*s.pin)],["Piston and gland",r0(s.type==="plunger"?140+3*s.bore:200+5*s.bore)],["Seal kit",r0((250+8*s.bore)*seal)],["Bearings and fittings",r0(((s.rodEnd==="sph")+(s.baseEnd==="sph"))*(180+12*s.pin)+(s.grease?30:0)+40)]];
  const plating=boughtRod?0:r0(Math.PI*s.rod*g.rodLen/1e4*9*fac),machine=r0(ops.reduce((a,o)=>a+(o.mc&&!MX[o.mc].vendor?o.min/60*MX[o.mc].rate:0),0)),paint=s.paint==="ral"?90:s.paint==="primer"?45:0,outsourced=ops.filter(o=>!o.mc).length*350;
  const direct=mat.reduce((a,[,v])=>a+v,0)+plating+machine+paint+outsourced,over=r0(direct*.15),margin=r0((direct+over)*.12),price=direct+over+margin;
  const newParts=parts.filter(p=>p.dec==="New"&&!p.bought),capex=newParts.reduce((a,p)=>a+(p.key==="base"||p.key==="rodEnd"?(s.vol>=300?180000:25000):p.key==="piston"||p.key==="gland"?12000:p.key==="tube"?8000:5000),0);
  return{mat,plating,machine,paint,outsourced,direct,over,margin,price,capex}}

/* ---------- Archive ---------- */
function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
const PN={tube:s=>`TB-${s.bore}-${s.od||autoOD(s)}`,base:s=>`BS-${s.bore}-${s.baseEnd.toUpperCase().slice(0,3)}-${s.pin}`,rod:s=>`RD-${s.rod}-${s.rodFinish==="chrome"?"CR":s.rodFinish==="nicr"?"NC":s.rodFinish==="nitro"?"QP":"IH"}`,rodEnd:s=>`RE-${s.rod}-${s.rodEnd.toUpperCase().slice(0,3)}-${s.pin}`,piston:s=>`PS-${s.bore}-${s.rod}${s.cushion!=="none"?"-C":""}`,gland:s=>`GL-${s.bore}-${s.rod}${s.type==="plunger"?"-P":""}`,seal:s=>`SK-${s.bore}-${s.rod}-${s.seal.toUpperCase().slice(0,3)}`};
const LESSONS=[
 {mode:"Rod seal extrusion",when:s=>s.pressure>=250,text:"Rod seal extruded at 250 bar peaks; gland gap was too large for the seal profile.",effect:"Back up ring added to the rod seal and gland bore tolerance tightened to H8."},
 {mode:"Gland loosened in field",when:s=>s.bore>=50,text:"Glands backed off under vibration on a harvester; torque was applied by hand.",effect:"Gland torque moved to a monitored nutrunner and thread locker added."},
 {mode:"Rod buckled",when:s=>s.stroke>=600,text:"Long stroke rod buckled under side load at full extension.",effect:"Buckling safety factor raised to 3.5 and stop tube length checked."},
 {mode:"Chrome pitting",when:s=>s.salt>=200||s.app==="marine",text:"Chrome pitted after one monsoon season on coastal machines.",effect:"Coastal and marine rods specified as nickel plus chrome."},
 {mode:"Port boss weld crack",when:s=>s.pressure>=210&&s.bore>=63,text:"Weld at the port boss cracked in pressure cycling.",effect:"Full penetration weld and dye penetrant check on first off of each batch."},
 {mode:"Circlip missing",when:s=>s.rodEnd==="sph"||s.baseEnd==="sph",text:"Bearing circlip missing on two cylinders at the customer.",effect:"Circlip presence checked at the vision station."}];
function buildArchive(){const R=rng(19110),pick=a=>a[Math.floor(R()*a.length)],recs=[];
  const mk=(o)=>{const s={...H_DEFAULTS,...o};s.od=s.od||autoOD(s);const g=geometry(s);s.closed=s.closed||g.minClosed;return s};
  const real=[
   {id:"P19110",title:"Double acting cylinder 40/32x80",year:2024,rev:"G",plant:"Plant 1",wipro:1,status:"Released",type:"double",bore:40,rod:32,stroke:80,closed:210,od:55,pressure:210,rodEnd:"sph",baseEnd:"sph",pin:20,port:"G1/4",rodFinish:"chrome",seal:"std",app:"agri",vol:1000,gT:150,pT:90,closedTol:1.5,strokeTol:1,marking:"YYWW 198212, Wipro order no, seal kit 198216"},
   {id:"P19112",title:"Double acting cylinder 50/25x110",year:2018,rev:"0",plant:"Plant 1",wipro:1,status:"Released",type:"double",bore:50,rod:25,stroke:110,closed:335,od:65,pressure:210,rodEnd:"sph",baseEnd:"sph",pin:20,port:"G1/4",rodFinish:"chrome",seal:"std",grease:!0,app:"agri",vol:700,gT:200,pT:150,closedTol:1.7,strokeTol:2,marking:"YYWW 181988, Wipro order no, seal kit 182764"},
   {id:"P19113",title:"Plunger cylinder 55/50x105",year:2010,rev:"A",plant:"Plant 2",wipro:1,status:"Released",type:"plunger",bore:55,rod:50,stroke:105,closed:280,od:75,pressure:210,rodEnd:"crosshole",baseEnd:"bush",pin:22.5,port:"G1/2",rodFinish:"chrome",seal:"std",app:"mhe",vol:400,gT:250,closedTol:1.4,strokeTol:.8,marking:"YYWW 478273, Wipro order no, seal kit 478274"}];
  for(const r of real)recs.push({...mk(r),...r});
  const traps=[
   {id:"P20431",title:"Boom cylinder 63/32x250",year:2021,customer:"CUST-021",exclusive:1,type:"double",bore:63,rod:32,stroke:250,closed:420,pressure:210,rodEnd:"sph",baseEnd:"sph",pin:25,port:"G3/8",app:"construction",rodFinish:"chrome"},
   {id:"P18822",title:"Lift cylinder 80/40x300",year:2016,status:"PPAP failed",type:"double",bore:80,rod:40,stroke:300,pressure:250,rodEnd:"clevis",baseEnd:"clevis",pin:30,port:"G3/8",app:"construction",rodFinish:"chrome",lesson:"Rod seal extrusion"},
   {id:"P18240",title:"Tipping cylinder 80/40x300",year:2014,type:"double",bore:80,rod:40,stroke:300,pressure:210,rodEnd:"clevis",baseEnd:"clevis",pin:30,port:"G3/8",app:"mhe",rodFinish:"chrome"},
   {id:"P17655",title:"Steering cylinder 50/28x160",year:2013,toolScrapped:1,type:"double",bore:50,rod:28,stroke:160,pressure:180,rodEnd:"clevis",baseEnd:"crosstube",pin:20,port:"G1/4",app:"agri",rodFinish:"chrome"},
   {id:"P21018",title:"Outrigger cylinder 100/50x500",year:2022,sealGone:1,type:"double",bore:100,rod:50,stroke:500,pressure:250,rodEnd:"sph",baseEnd:"sph",pin:40,port:"G1/2",app:"construction",rodFinish:"ih_chrome"}];
  for(const t of traps)recs.push({plant:"Plant "+(1+Math.floor(R()*3)),status:"Released",...mk(t),...t});
  const fam=[[32,[16,18,20]],[40,[20,22,25,28]],[50,[25,28,32,36]],[55,[40,50]],[63,[32,36,40,45]],[80,[40,45,50]],[100,[50,56,63]],[125,[63,70,80]]];
  let n=17000;
  while(recs.length<1420){const [b,rods]=pick(fam),rod=pick(rods),app=pick(["agri","agri","agri","construction","construction","mhe","mhe","industrial","general","marine"]),type=b===55&&rod>=40?"plunger":R()<.12?"single":"double",
    stroke=Math.round((50+R()*(b>=80?750:450))/10)*10,pressure=type==="double"?pick([160,180,200,210,210,250]):pick([160,180,210]),year=2010+Math.floor(R()*16),
    rodEnd=type==="plunger"?"crosshole":pick(["sph","sph","sph","bush","clevis","thread"]),baseEnd=pick(["sph","sph","bush","clevis","crosstube","flange","trunnion"]),pin=pinFor(b),
    s={type,bore:b,rod,stroke,pressure,rodEnd,baseEnd,pin,port:b<=50?"G1/4":b<=80?"G3/8":b<=100?"G1/2":"G3/4",rodFinish:app==="marine"?"nicr":app==="construction"&&R()<.5?"ih_chrome":"chrome",seal:R()<.06?"lowtemp":R()<.05?"fkm":"std",cushion:R()<.15?pick(["rod","base","both"]):"none",grease:R()<.4,app};
    if(R()<.45){s.closed=0}else s.closed=null;
    const rec=mk(s);if(s.closed===null)rec.closed=geometry(rec).minClosed+Math.round(R()*6)*10;
    n+=1+Math.floor(R()*3);
    const status=R()<.025?"PPAP failed":R()<.06?"Obsolete":"Released",lesson=status==="PPAP failed"?(pick(LESSONS.filter(l=>l.when(rec)))||{mode:"Gland loosened in field"}).mode:R()<.05?(LESSONS.filter(l=>l.when(rec))[0]||{}).mode:void 0;
    recs.push({...rec,id:"P"+n,title:`${TYPES[type].label.split(",")[0]} ${b}/${rod}x${stroke}`,year,plant:"Plant "+(1+Math.floor(R()*4)),status,customer:R()<.1?pick(CUSTOMERS.slice(1)):"OPEN",exclusive:R()<.04?1:0,toolScrapped:R()<.02?1:0,sealGone:R()<.02?1:0,lesson,vol:Math.round(50+R()*1500)})}
  return recs}

/* ---------- Search ---------- */
const CMP=[
 {k:"type",w:3,label:"Cylinder type",f:(s,r)=>s.type===r.type?1:0,show:v=>TYPES[v].label},
 {k:"bore",w:3,label:"Bore",f:(s,r)=>s.bore===r.bore?1:Math.max(0,1-Math.abs(s.bore-r.bore)/s.bore*4),show:v=>`${v} mm`},
 {k:"rod",w:2.5,label:"Rod",f:(s,r)=>s.rod===r.rod?1:Math.max(0,1-Math.abs(s.rod-r.rod)/s.rod*4),show:v=>`${v} mm`},
 {k:"stroke",w:2,label:"Stroke",f:(s,r)=>s.stroke===r.stroke?1:Math.max(0,1-Math.abs(s.stroke-r.stroke)/s.stroke*2),show:v=>`${v} mm`},
 {k:"closed",w:1.5,label:"Closed length",f:(s,r,g)=>Math.abs(g.closed-r.closed)<=g.tol?1:Math.max(0,1-Math.abs(g.closed-r.closed)/g.closed*3),show:v=>`${v} mm`,req:(s,g)=>g.closed},
 {k:"pressure",w:1.5,label:"Pressure rating",f:(s,r)=>r.pressure>=s.pressure?1:Math.max(0,1-(s.pressure-r.pressure)/s.pressure*3),show:v=>`${v} bar`},
 {k:"rodEnd",w:1,label:"Rod end",f:(s,r)=>s.rodEnd===r.rodEnd?1:0,show:v=>ENDS[v].label},
 {k:"baseEnd",w:1,label:"Base end",f:(s,r)=>s.baseEnd===r.baseEnd?1:0,show:v=>ENDS[v].label},
 {k:"pin",w:1,label:"Pin",f:(s,r)=>s.pin===r.pin?1:0,show:v=>`${v} mm`},
 {k:"port",w:.6,label:"Ports",f:(s,r)=>s.port===r.port?1:0,show:v=>v},
 {k:"rodFinish",w:.8,label:"Rod finish",f:(s,r)=>FINISH[r.rodFinish].salt>=s.salt?1:0,show:v=>FINISH[v].label},
 {k:"seal",w:.8,label:"Seal range",f:(s,r)=>SEALS[r.seal].min<=s.tempMin&&SEALS[r.seal].max>=s.tempMax?1:0,show:v=>SEALS[v].label},
 {k:"cushion",w:.5,label:"Cushioning",f:(s,r)=>s.cushion===r.cushion?1:0,show:v=>CUSHION[v]}];
function search(s,g,archive){const W=CMP.reduce((a,c)=>a+c.w,0),scored=[];
  for(const r of archive){if(r.status==="Obsolete")continue;let tot=0;const rows=CMP.map(c=>{const sim=c.f(s,r,g);tot+=sim*c.w;return{key:c.k,label:c.label,req:c.show(c.req?c.req(s,g):s[c.k]),val:c.show(r[c.k]),sim,ok:sim>=.999}});
    scored.push({rec:r,score:tot/W,rows,gaps:rows.filter(x=>!x.ok)})}
  scored.sort((a,b)=>b.score-a.score||b.rec.year-a.rec.year);
  const excluded=[],matches=[];for(const m of scored){const why=m.rec.exclusive&&m.rec.customer!==s.customer?`Exclusive to ${m.rec.customer}. Cannot be offered to ${s.customer==="OPEN"?"another customer":s.customer}.`:m.rec.status==="PPAP failed"?`Failed PPAP${m.rec.lesson?` (${m.rec.lesson.toLowerCase()})`:""}. Not reusable; its lesson is applied below.`:null;
    if(why){if(m.score>=.85&&excluded.length<6)excluded.push({...m,reason:why})}else if(matches.length<40)matches.push(m)}
  const best=matches[0],core=best&&best.rec.type===s.type&&best.rec.bore===s.bore,verdict=best&&best.gaps.length===0?"reuse":core&&best.score>=.6?"mix":"new";
  const lessons=[];for(const l of LESSONS){if(!l.when(s))continue;const src=archive.filter(r=>r.lesson===l.mode).sort((a,b)=>b.year-a.year)[0];if(src)lessons.push({...l,recId:src.id,year:src.year})}
  return{scanned:archive.length,matches,excluded,best,verdict,lessons}}

/* ---------- Part decisions ---------- */
const COMPONENTS=[
 {key:"tube",name:"Cylinder tube",lenKey:"tubeLen"},{key:"base",name:"Base and base end"},{key:"rod",name:"Piston rod",lenKey:"rodLen"},{key:"rodEnd",name:"Rod end"},
 {key:"piston",name:"Piston",skip:s=>s.type==="plunger"},{key:"gland",name:"Gland"},{key:"seal",name:"Seal kit",bought:1},
 {key:"bearing",name:"Spherical bearings and circlips",bought:1,skip:s=>s.rodEnd!=="sph"&&s.baseEnd!=="sph"},{key:"grease",name:"Grease nipples",bought:1,skip:s=>!s.grease},{key:"ports",name:`Port bosses`}];
function decideParts(s,g,srch,choice,archive){const recs=archive.filter(r=>r.status!=="PPAP failed"&&!(r.exclusive&&r.customer!==s.customer)),best=srch.best,parts=[];
  for(const c of COMPONENTS){if(c.skip&&c.skip(s))continue;
    if(c.key==="bearing"){parts.push({...c,dec:"Bought out",pn:`GE ${s.pin} ES 2RS`,src:null,why:`Standard bearing for the ${s.pin} mm pin`});continue}
    if(c.key==="grease"){parts.push({...c,dec:"Bought out",pn:"M6 grease nipple",src:null,why:"Catalogue part"});continue}
    if(c.key==="ports"){parts.push({...c,dec:"Carry over",pn:`PB-${s.port.replace("/","")}`,src:"Standard",why:`${s.port} boss is a standard part`});continue}
    const pn=PN[c.key](s);let dec,src=null,why;
    if(choice==="new"&&!c.bought){dec="New";why="New design chosen, so this part is designed to the specification"}
    else{const same=(choice!=="new"&&best&&PN[c.key](best.rec)===pn)?best.rec:recs.filter(r=>PN[c.key](r)===pn).sort((a,b)=>b.year-a.year)[0];
      if(same){src=same.id;const lenDiff=c.lenKey&&r0(geometry(same)[c.lenKey])!==g[c.lenKey];dec=lenDiff?"Modify":"Carry over";why=lenDiff?`Same section as ${same.id}, cut to ${g[c.lenKey]} mm instead of ${r0(geometry(same)[c.lenKey])} mm`:`Same part as in ${same.id}`;
        if(c.key==="seal"&&same.sealGone){dec="Carry over, second source";why=`Same kit as ${same.id}, but its seal supplier is discontinued. Qualify a second source.`}
        if((c.key==="base"||c.key==="rodEnd")&&same.toolScrapped){dec="Carry over, rebuild tool";why=`Proven design from ${same.id}, but its forging die was scrapped. Tooling is rebuilt.`}}
      else{dec="New";why=c.bought?"No released kit for this bore, rod and compound. Seal supplier to quote.":"No released part with this section in the archive"}}
    parts.push({...c,pn,dec,src,why})}
  const reused=parts.filter(p=>p.dec!=="New").length;return{parts,reusePct:r0(reused/parts.length*100)}}

/* ---------- Rules ---------- */
function rules(s,g,extra){const out=[],add=(code,severity,field,message,fix)=>out.push({code,severity,field,message,fix});
  if(s.telescopic){add("H01","block","type","Telescopic cylinders have no template in this pack.","Route to a design engineer. Single stage cylinders only for now.");return out}
  if(s.type==="double"&&s.rod>=s.bore)add("H02","block","rod",`A ${s.rod} mm rod cannot run in a ${s.bore} mm bore.`,`Use a rod of at most ${ceilStd(.7*s.bore,STD_ROD)} mm, or a plunger cylinder.`);
  else if(s.type==="plunger"&&s.bore-s.rod<2)add("H02","block","rod",`The plunger needs at least 2 mm clearance in the tube; ${s.bore} over ${s.rod} leaves ${s.bore-s.rod} mm.`,`Use a ${s.rod+5} mm tube bore or a smaller plunger.`);
  else if(s.type==="double"&&s.rod/s.bore>.8)add("H03","warn","rod",`Rod to bore ratio ${r1(s.rod/s.bore)} leaves a small annulus, pull force ${r1(pullKN(s))} kN.`,"Check the return force is enough.");
  if(s.type!=="double"&&s.pull>0)add("H04","block","pull",`A ${TYPES[s.type].label.toLowerCase()} cylinder cannot pull ${s.pull} kN.`,"Use a double acting cylinder.");
  const push=pushKN(s);if(s.load>0&&push<s.load){const b=minBoreFor(s.load,s.pressure);add("H10","block","bore",`Push force at ${s.pressure} bar is ${r1(push)} kN, below the ${s.load} kN load.`,b?`Use at least a ${b} mm bore, or raise the pressure to ${Math.ceil(s.load*1.1/(Math.PI/4*s.bore**2)*1e4)} bar.`:"No standard bore is large enough.")}
  if(s.pull>0&&s.type==="double"&&pullKN(s)<s.pull)add("H11","block","rod",`Pull force is ${r1(pullKN(s))} kN, below the ${s.pull} kN pull load.`,"Use a larger bore or a smaller rod.");
  if(!(s.type==="double"&&s.rod>=s.bore)){const b=buckling(s,g);const basis=s.load>0&&b.P<=s.load?`the ${s.load} kN load`:`full push at ${s.pressure} bar (${b.P} kN)${s.load>0?`, above the ${s.load} kN load because the relief valve allows it`:""}`;if(b.sf<2){const mr=minRodFor(s,g);add("H12","block","rod",`Rod buckles at ${g.extended} mm extended: Euler limit ${b.F} kN against ${basis}, safety factor ${b.sf}.`,mr?`Use at least a ${mr} mm rod for a factor of 3.`:"No standard rod is enough. Shorten the stroke or add guidance.")}else if(b.sf<3){const mr=minRodFor(s,g);add("H12","warn","rod",`Buckling safety factor is ${b.sf} at ${g.extended} mm extended, against ${basis}; 3 is the target.`,mr?`A ${mr} mm rod gives 3.`:"Shorten the stroke.")}}
  if(g.wall<g.wallReq)add("H13","block","od",`Tube wall ${g.wall} mm is thinner than the ${g.wallReq} mm needed at ${s.pressure} bar.`,`Use at least a ${Math.ceil(s.bore+2*g.wallReq)} mm tube OD.`);
  if(s.closed>0&&s.closed<g.minClosed)add("H14","block","closed",`Closed length ${s.closed} mm is shorter than the ${g.minClosed} mm the stroke and end parts need.`,`Allow ${g.minClosed} mm, or cut the stroke to ${s.stroke-(g.minClosed-s.closed)} mm.`);
  else if(g.extra>=25)add("H15","info","closed",`Closed length leaves ${g.extra} mm over the minimum, so a stop tube or rod extension of ${g.extra} mm is added.`);
  if(!STD_BORE.includes(s.bore)&&!COMMON_BORE.includes(s.bore))add("H20","warn","bore",`${s.bore} mm is not a standard bore, so tube, piston and seals are special.`,`Nearest standard bores are ${[...STD_BORE].sort((a,b)=>Math.abs(a-s.bore)-Math.abs(b-s.bore)).slice(0,2).join(" and ")} mm.`);
  if(!STD_ROD.includes(s.rod))add("H21","warn","rod",`${s.rod} mm is not a standard rod, so bar and seals are special.`,`Nearest standard rods are ${[...STD_ROD].sort((a,b)=>Math.abs(a-s.rod)-Math.abs(b-s.rod)).slice(0,2).join(" and ")} mm.`);
  const sl=SEALS[s.seal];if(s.tempMin<sl.min||s.tempMax>sl.max)add("H22","block","seal",`${sl.label} seals cover ${sl.min} to ${sl.max} C; the brief asks for ${s.tempMin} to ${s.tempMax} C.`,s.tempMin<sl.min?"Use the low temperature compound.":"Use FKM seals.");
  const fn=FINISH[s.rodFinish];if(s.salt>fn.salt)add("H23","warn","rodFinish",`${fn.label} holds about ${fn.salt} h salt spray; ${s.salt} h is asked.`,s.salt<=240?"Use nitrocarburised or nickel plus chrome.":"Use nickel plus chrome.");
  if(s.market==="EU"&&["chrome","ih_chrome","nicr"].includes(s.rodFinish))add("H24","info","rodFinish","Hard chrome for the EU is plated with hexavalent chromium, which is under REACH authorisation.","Confirm the plater's authorisation or quote a nitrocarburised rod.");
  const pv=portVel(s);if(pv>8)add("H25","warn","port",`Oil speed in the ${s.port} port is ${pv} m/s at ${s.speed} mm/s; 8 m/s is the usual limit.`,`Use ${Object.keys(PORTS).find(k=>portVel({...s,port:k})<=8)||"a larger port or slower speed"}.`);
  if(s.rodEnd==="sph"||s.baseEnd==="sph"){const c0=r1(.365*s.pin**2);if(Math.max(push,s.load)>c0/2)add("H26","warn","pin",`Push ${r1(Math.max(push,s.load))} kN is above half the static rating of a GE ${s.pin} bearing (about ${c0} kN).`,`Use a ${ceilStd(Math.sqrt(Math.max(push,s.load)*2/.365),[16,20,25,30,35,40,45,50,60])||60} mm pin.`)}
  if(g.testP>315)add("H30","warn","pressure",`Proof test at ${g.testP} bar is above the 315 bar test bench.`,"Plan a higher pressure bench or outsource the proof test.");
  if(g.gTorque>220)add("H31","warn","bore",`Gland torque of about ${g.gTorque} Nm is above the 220 Nm nutrunner.`,"Add a higher torque tool or a monitored torque multiplier.");
  if(!(s.bore>=40&&s.bore<=125))add("H32","info","bore",`${s.bore} mm is outside the skiving machine range of 40 to 125 mm, so honed tube is bought in.`);
  if(!(s.rod>=16&&s.rod<=80))add("H33","info","rod",`${s.rod} mm is outside the grinder range of 16 to 80 mm, so ground and chromed bar is bought in.`);
  if(g.tubeLen>1500||g.rodLen>1500)add("H34","block","stroke",`Tube ${g.tubeLen} mm or rod ${g.rodLen} mm is longer than the 1500 mm lathe bed.`,"Outsource turning, or split into a shorter stroke.");
  else if(g.tubeLen>1000||g.rodLen>1000)add("H34","info","stroke","Parts are over 1000 mm, so only TL-01 can turn them.");
  if(s.vol<50)add("H40","info","vol",`At ${s.vol} a month, base and rod end are machined from bar instead of forged.`);
  if(extra&&extra.load){const over=extra.load.filter(l=>l.pct>100).sort((a,b)=>b.pct-a.pct);if(over.length)add("H41","warn","vol",`At ${s.vol.toLocaleString("en-IN")} a month ${over.length===1?"one machine is":over.length+" machines are"} over capacity: ${over.slice(0,4).map(l=>`${l.id} ${l.pct} percent`).join(", ")}${over.length>4?" and more":""}.`,"Add a shift, a second machine, or phase the ramp up.")}
  if(extra&&extra.cost&&s.cost>0&&extra.cost.price>s.cost)add("H42","warn","cost",`Estimated price Rs ${extra.cost.price.toLocaleString("en-IN")} is above the Rs ${s.cost.toLocaleString("en-IN")} target.`,"Review with commercial.");
  return out}

/* ---------- FMEA, control plan, inspection ---------- */
function ap(S,O,D){return S>=9&&(O>=4||D>=5)?"High":S>=7&&O>=5?"High":S*O*D>=120?"Medium":S>=7&&O>=4?"Medium":"Low"}
function fmea(s,g,srch){const b=buckling(s,g),rows=[],add=(item,mode,effect,S,cause,O,prev,det,D,action,source)=>rows.push({item,mode,effect,S,cause,O,prev,det,D,ap:ap(S,O,D),action:action||"None needed",source:source||"Engine"});
  add("Piston rod","Rod buckles","Loss of function, injury risk",10,"Rod too slender for extended length",b.sf<2.5?7:b.sf<3.5?4:2,`Euler check, factor ${b.sf}`,"Design review",4,b.sf<3.5?"Increase rod diameter":"","Buckling check");
  add("Tube","Tube bursts or swells","Oil release, injury risk",10,"Wall too thin for pressure",g.wall<g.wallReq?7:2,`Wall ${g.wall} mm against ${g.wallReq} mm required`,`Proof test at ${g.testP} bar`,3);
  const sl=SEALS[s.seal],sOk=s.tempMin>=sl.min&&s.tempMax<=sl.max;add("Seals","External leak at rod","Oil leak, customer complaint",7,sOk?"Seal wear":"Compound outside its temperature range",sOk?3:7,`${sl.label}, ${sl.min} to ${sl.max} C`,"Leak test",3,sOk?"":"Change seal compound");
  const fn=FINISH[s.rodFinish];add("Rod surface","Corrosion pits the rod","Seal damage, leak",7,"Coating below the salt spray need",s.salt>fn.salt?6:2,fn.label,"Salt spray on first lot",5,s.salt>fn.salt?"Upgrade the rod finish":"");
  add("Gland","Gland loosens","Rod drops out, injury risk",9,"Torque too low or not locked",3,`${g.gTorque} Nm with thread locker`,"Torque logged per piece",2);
  if(s.type!=="plunger")add("Piston","Piston nut loosens","Loss of function",8,"Torque not applied",3,`${g.pTorque} Nm with set screw`,"Torque logged per piece",2);
  if(s.rodEnd==="sph"||s.baseEnd==="sph")add("Bearings","Bearing comes out of the eye","Machine stops, injury risk",9,"Circlip missing",3,"Circlip groove and staking","Vision check of circlip",3);
  add("Ports","Port boss weld cracks","Oil release",8,"Weld fatigue in pressure cycling",s.pressure>=250?5:3,"Weld procedure qualified","Dye penetrant on first off",4);
  for(const l of srch.lessons){const r=rows.find(x=>x.mode.toLowerCase().includes(l.mode.split(" ")[0].toLowerCase()));if(r){r.action=l.effect;r.source=`Lesson ${l.recId}`;r.O=Math.max(2,r.O-1);r.ap=ap(r.S,r.O,r.D)}}
  return rows}
function inspectionChars(s,g){const C=[],add=(char,nom,tol,unit,cls,gauge,op)=>C.push({char,nom,tol,unit:unit||"mm",cls:cls||"",gauge,op});
  add("Closed length, pin centre to pin centre",g.closed,g.tol,"mm","SC","Vision station",160);
  add("Stroke",s.stroke,g.stol,"mm","SC","Vision station, extended",160);
  add("Bore diameter",s.bore,Math.max(.02,Math.round(s.bore*.0005*100)/100),"mm","SC","Bore gauge",30);
  add(s.type==="plunger"?"Plunger diameter":"Rod diameter",s.rod,Math.max(.02,Math.round(s.rod*.0005*100)/100),"mm","SC","Micrometer",50);
  add("Tube outer diameter",g.od,.3,"mm","","Vernier",20);
  if(ENDS[s.rodEnd].pinned)add("Rod end bore",s.pin,null,"mm","","Plug gauge",s.rodEnd==="sph"?100:70);
  if(ENDS[s.baseEnd].pinned)add("Base end bore",s.pin,null,"mm","","Plug gauge",s.baseEnd==="sph"?100:70);
  add("First port from base pin",g.port2,.5,"mm","","Vision station",160);add("Port to port",r1(g.port1-g.port2),.5,"mm","","Vision station",160);
  add(`Port thread ${s.port}, ${s.type==="double"?2:1} places`,"Go, no go",null,"","","Thread gauge",80);
  add("Gland torque",g.gTorque,r1(g.gTorque*.05),"Nm","CC","Nutrunner log",120);
  if(s.type!=="plunger")add("Piston torque",g.pTorque,r1(g.pTorque*.05),"Nm","CC","Nutrunner log",120);
  add(`Proof test, ${g.testP} bar`,"No leak",null,"","CC","Test bench",130);
  if(s.rodEnd==="sph"||s.baseEnd==="sph")add("Circlips present","Present",null,"","SC","Vision station",160);
  add("Marking",g.marking||"YYWW, order no, seal kit",null,"","","Vision station",160);
  return C}
function controlPlan(s,g,ops,chars){return chars.map(c=>{const o=ops.find(x=>x.op===c.op)||ops[ops.length-1];const crit=c.cls==="CC",sc=c.cls==="SC";
  return{op:o.op,step:o.name,char:c.char,cls:c.cls||"",spec:typeof c.nom==="number"?(c.tol?`${c.nom} ± ${c.tol} ${c.unit}`:`${c.nom} ${c.unit}`):c.nom,method:c.gauge,sample:crit||sc?"100 percent":"5 per batch",freq:crit||sc?"Every piece":"Start of batch",control:crit?"Interlock, no release on fail":sc?"SPC chart":"Check sheet",react:crit?"Quarantine, inform quality head":"Stop, adjust, recheck last batch"}})}

/* ---------- Run all ---------- */
function runAll(s,archive,choice){let g=geometry(s);const srch=search(s,g,archive);if((choice||srch.verdict)==="reuse"&&srch.best){const w=srch.best.rec;if(!s.od&&w.od){s={...s,od:w.od};g=geometry(s)}}if((choice||srch.verdict)==="reuse"&&srch.best&&srch.best.rec.wipro){const w=srch.best.rec;if(w.marking)g.marking=w.marking;if(w.gT)g.gTorque=w.gT;if(w.pT)g.pTorque=w.pT;if(w.closedTol)g.tol=w.closedTol;if(w.strokeTol)g.stol=w.strokeTol;g.fromDrawing=w.id}const pre=rules(s,g),blocked=pre.some(r=>r.severity==="block");
  const verdict=choice||srch.verdict,dp=decideParts(s,g,srch,verdict,archive),ops=processPlan(s,g),load=loadCheck(ops,s.vol),cost=costing(s,g,ops,dp.parts),rl=rules(s,g,{load,cost}),fm=fmea(s,g,srch),chars=inspectionChars(s,g),cp=controlPlan(s,g,ops,chars);
  return{s,g,search:srch,verdict,engineVerdict:srch.verdict,blocked,rules:rl,parts:dp.parts,reusePct:dp.reusePct,ops,load,cost,fmea:fm,chars,cp,buck:buckling(s,g),push:r1(pushKN(s)),pull:r1(pullKN(s)),portVel:portVel(s)}}
if(typeof module!=="undefined")module.exports={readHydBrief,composeHyd,buildArchive,runAll,geometry,H_DEFAULTS,hNorm};
