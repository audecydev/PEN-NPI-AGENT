/* ============ Part design library: the design agent's tools ============
   Planning level formulas and catalogue values. Seal housings follow the usual
   ISO 5597 / ISO 7425 proportions, bearings are GE..ES sizes, threads are metric fine.
   Every value here is for the engineer to confirm with the seal and bearing suppliers. */
const desc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const MAT={E355:{label:"E355 tube steel",ys:355},S355:{label:"S355J2 plate or forging",ys:355},C45:{label:"C45 normalised",ys:340},"42CrMo4":{label:"42CrMo4 quenched and tempered",ys:650},"20MnV6":{label:"20MnV6 rod bar",ys:470}};
const GE={16:{D:30,B:14},20:{D:35,B:16},25:{D:42,B:20},30:{D:47,B:22},35:{D:55,B:25},40:{D:62,B:28},45:{D:68,B:32},50:{D:75,B:35},60:{D:90,B:44}};
const geRating=d=>Math.round(.365*d*d);
function rodSealHousing(d){return d<=25?{S:4,L:6.3}:d<=50?{S:5,L:8}:d<=100?{S:7.5,L:10}:{S:10,L:12.5}}
function wiperHousing(d){return d<=50?{S:4,L:5}:{S:5,L:7}}
function pistonSealHousing(D){return D<=50?{S:5,L:20}:D<=100?{S:7.5,L:25}:{S:10,L:32}}
function threadPitch(d){return d<=12?1.25:d<=27?1.5:d<=64?2:3}
const tStress=(d,p)=>Math.PI/4*(d-.9382*p)**2;
function glandThread(bore){const p=threadPitch(bore+4);return`M${Math.ceil(bore+.5+1.0825*p)}x${p}`}
function pistonThread(s){const F=forces(s),ys=MAT["20MnV6"].ys;for(let d=Math.floor((s.rod-4)/2)*2;d>=8;d-=2){const p=threadPitch(d);if(F.pull/tStress(d,p)<=ys/2&&F.push/(Math.PI/4*(s.rod**2-(d+1)**2))<=ys/1.5)return`M${d}x${p}`}return"none fits: the rod is too small for this pressure"}
function forces(s){const push=s.pressure/10*Math.PI/4*s.bore**2,pull=s.type==="double"?s.pressure/10*Math.PI/4*(s.bore**2-s.rod**2):0,gland=s.type==="double"?pull:push;return{push:Math.round(push),pull:Math.round(pull),gland:Math.round(gland),eye:Math.round(Math.max(push,pull,(s.load||0)*1e3,(s.pull||0)*1e3))}}
const PART_KIND={"Gland":"gland","Piston":"piston","Base and base end":"base","Rod end":"rodEnd","Seal kit":"seal","Cylinder tube":"tube","Piston rod":"rod"};

/* what the design agent needs to know about each new part */
function partBrief(kind,s,g){const F=forces(s),rs=rodSealHousing(s.rod),wp=wiperHousing(s.rod),ps=pistonSealHousing(s.bore);
 const common={loads_N:F,pressure_bar:s.pressure,proof_bar:Math.round(s.pressure*1.5),bore:s.bore,rod:s.rod,tube_od:g.od,stroke:s.stroke,materials:Object.fromEntries(Object.entries(MAT).map(([k,v])=>[k,`${v.label}, yield ${v.ys} MPa`])),allowable:"static: yield / 2 at working pressure; welds 0.7 x yield / 2"};
 if(kind==="gland")return{...common,part:"Gland, screws into the tube mouth",interfaces:{rod_seal_housing:{d:s.rod,D:s.rod+2*rs.S,L_min:rs.L},wiper_housing:{d:s.rod,D:s.rod+2*wp.S,L_min:wp.L},thread_rule:"external metric fine thread; minor diameter at least bore + 0.5 so the piston passes; major diameter at most tube OD minus 6",suggested_thread:glandThread(s.bore)},params:"thread_d, thread_p, engagement, length, guide_width, rod_seal{D,L}, wiper{D,L}, static_oring_cs, material"};
 if(kind==="piston")return{...common,part:"Piston, on the rod spigot, held by a nut",interfaces:{piston_seal_housing:{D:s.bore,groove_d:s.bore-2*ps.S,L_min:ps.L},wear_ring:"2.5 mm thick, 5.6 or 9.7 mm wide",rod_thread_rule:"thread major at most rod minus 4 so the shoulder can carry the push",suggested_thread:pistonThread(s)},params:"width, seal{groove_d,L}, wear_rings[widths], thread_d, thread_p, material",note:s.type==="plunger"?"Plunger cylinders have no piston; only a stop ring.":""};
 if(kind==="base"||kind==="rodEnd"){const end=kind==="base"?s.baseEnd:s.rodEnd;return{...common,part:kind==="base"?"Base, welded into the tube, with the base mounting":"Rod end, welded or threaded onto the rod",mounting:end,pin:s.pin,bearing:end==="sph"?{type:`GE ${s.pin} ES`,housing_bore:GE[s.pin]?GE[s.pin].D:null,width:GE[s.pin]?GE[s.pin].B:null,static_rating_kN:geRating(s.pin)}:end==="bush"?{type:"steel bush, greased",housing_bore:s.pin+5,bearing_pressure_limit_MPa:30}:{type:"pin direct or bush",bearing_pressure_limit_MPa:30},params:end==="flange"?"eye_od (flange outer diameter), eye_width (flange thickness), housing_bore (spigot), centre_to_shoulder (flange face to weld), bolt_count, bolt_d, weld_throat, material":end==="trunnion"?"eye_od (trunnion block outer diameter), eye_width (journal length per side), trunnion_pin_d (journal diameter, yours to choose; bending and bearing pressure both depend on it), housing_bore (tube seat), centre_to_shoulder (pin axis to weld), weld_throat, material":"eye_od, eye_width, housing_bore, centre_to_shoulder, weld_throat (base or welded rod end), material"}}
 if(kind==="seal")return{...common,part:"Seal kit",housings:{rod_seal:{d:s.rod,D:s.rod+2*rs.S,L:rs.L},wiper:{d:s.rod,D:s.rod+2*wp.S,L:wp.L},piston_seal:s.type!=="plunger"?{D:s.bore,d:s.bore-2*ps.S,L:ps.L}:null},temperature:[s.tempMin,s.tempMax],compound:s.seal,params:"items[{position, profile, size, compound}]"};
 if(kind==="tube")return{...common,part:"Tube",length:g.tubeLen,wall_needed:g.wallReq,params:"od, length, material"};
 if(kind==="rod")return{...common,part:"Rod",length:g.rodLen,params:"diameter, length, material, finish"};
 return common}

/* checks on a proposed part; returns derived dimensions the assembly uses */
function checkPart(kind,p,s,g){const F=forces(s),c=[],add=(name,value,limit,ok,unit)=>c.push({name,value:Math.round(value*10)/10,limit:Math.round(limit*10)/10,unit:unit||"",ok:!!ok}),m=MAT[p.material]||MAT.C45,allow=m.ys/2,num=k=>Number(p[k]);let derived={};
 if(kind==="gland"){const d=num("thread_d"),pt=num("thread_p")||threadPitch(d),le=num("engagement"),Lg=num("length"),gw=num("guide_width"),minor=d-1.0825*pt,rs=rodSealHousing(s.rod),wp=wiperHousing(s.rod);
  add("Thread minor diameter clears the bore, mm",minor,s.bore+.5,minor>=s.bore+.5,"mm");
  add("Thread major leaves 3 mm wall in the tube, mm",d,g.od-6,d<=g.od-6,"mm");
  const shear=F.gland/(Math.PI*d*le*.5);add("Thread shear at working pressure, MPa",shear,.58*allow,shear<=.58*allow,"MPa");
  add("Engagement at least 0.6 x thread diameter, mm",le,.6*d,le>=.6*d,"mm");add("Engagement fits in the gland length, mm",le,Lg,le<=Lg,"mm");
  const rsD=Number(p.rod_seal&&p.rod_seal.D),rsL=Number(p.rod_seal&&p.rod_seal.L);add("Rod seal housing diameter, mm",rsD,s.rod+2*rs.S,Math.abs(rsD-(s.rod+2*rs.S))<=.2,"mm");add("Rod seal housing length, mm",rsL,rs.L,rsL>=rs.L,"mm");
  const wpL=Number(p.wiper&&p.wiper.L);add("Wiper housing length, mm",wpL,wp.L,wpL>=wp.L,"mm");
  const needGuide=s.stroke/s.rod>15?.6*s.rod:.4*s.rod;add("Guide width for the stroke, mm",gw,needGuide,gw>=needGuide,"mm");
  const stack=rsL+wpL+gw+3*3;add("Length holds seals, guide and lands, mm",Lg,stack,Lg>=stack,"mm");
  derived={glandLength:Lg}}
 else if(kind==="piston"){const w=num("width"),d=num("thread_d"),pt=num("thread_p")||threadPitch(d),ps=pistonSealHousing(s.bore),gd=Number(p.seal&&p.seal.groove_d),gl=Number(p.seal&&p.seal.L),wr=(p.wear_rings||[]).map(Number).filter(x=>x>0),m2=MAT[p.rod_material]||MAT["20MnV6"];
  add("Seal groove diameter, mm",gd,s.bore-2*ps.S,Math.abs(gd-(s.bore-2*ps.S))<=.2,"mm");add("Seal groove length, mm",gl,ps.L,gl>=ps.L,"mm");
  const st=F.pull/tStress(d,pt);add("Rod thread stress under pull, MPa",st,m2.ys/2,st<=m2.ys/2,"MPa");
  add("Thread major leaves a 2 mm shoulder, mm",d,s.rod-4,d<=s.rod-4,"mm");
  const sh=F.push/(Math.PI/4*(s.rod**2-(d+1)**2));add("Shoulder bearing stress under push, MPa",sh,m2.ys/1.5,sh<=m2.ys/1.5,"MPa");
  const stack=gl+wr.reduce((a,x)=>a+x,0)+2*3;add("Width holds seal, wear rings and lands, mm",w,stack,w>=stack,"mm");
  derived={pistonWidth:w}}
 else if(kind==="base"||kind==="rodEnd"){const R=num("eye_od")/2,t=num("eye_width"),hb=num("housing_bore"),cs=num("centre_to_shoulder"),a=num("weld_throat"),F_=F.eye,end=kind==="base"?s.baseEnd:s.rodEnd;
  if(end==="flange"){const n=num("bolt_count"),bd=num("bolt_d"),bp=threadPitch(bd),bs=F_/(n*tStress(bd,bp));add("Bolt stress, grade 8.8, MPa",bs,320,n>0&&bs<=320,"MPa");add("Flange thickness at least bolt diameter, mm",t,bd,t>=bd,"mm")}
  else if(end==="trunnion"){const tp=num("trunnion_pin_d")||s.pin,pr=F_/(2*tp*t);add("Trunnion pin bearing pressure, two pins, MPa",pr,30,pr<=30,"MPa");const sb=F_/2*(t/2)/(Math.PI*tp**3/32);add("Trunnion pin bending, MPa",sb,MAT["42CrMo4"].ys/2,sb<=MAT["42CrMo4"].ys/2,"MPa")}
  else if(ENDS[end]&&ENDS[end].pinned){const net=F_/(2*(R-hb/2)*t);add("Eye net section tension, MPa",net,allow,net<=allow,"MPa");
   const tear=F_/(2*t*(R-hb/2));add("Eye tear out shear, MPa",tear,.58*allow*1.7,tear<=.58*allow*1.7,"MPa");
   if(end==="sph"){const ge=GE[s.pin];add("Housing bore fits the bearing, mm",hb,ge?ge.D:0,ge&&Math.abs(hb-ge.D)<=.1,"mm");add("Eye width at least bearing width, mm",t,ge?ge.B:0,ge&&t>=ge.B,"mm");add("Bearing static rating against the force, kN",geRating(s.pin),F_/1e3,geRating(s.pin)>=F_/1e3,"kN")}
   else{const pr=F_/(s.pin*t);add("Pin bearing pressure, MPa",pr,30,pr<=30,"MPa")}
   add("Eye clears the shoulder: centre to shoulder at least eye radius plus 3, mm",cs,R+3,cs>=R+3,"mm")}
  else add("Centre to shoulder given, mm",cs,1,cs>0,"mm");
  if(kind==="base"||p.welded){const D=kind==="base"?g.od:s.rod,wt=F.push/(Math.PI*D*a);add("Weld throat stress, MPa",wt,.7*m.ys/2,wt<=.7*m.ys/2,"MPa")}
  derived=kind==="base"?{baseLength:cs}:{rodEndLength:cs}}
 else if(kind==="seal"){const items=p.items||[];add("Rod seal listed",items.some(i=>/rod/i.test(i.position))?1:0,1,items.some(i=>/rod/i.test(i.position)),"");add("Wiper listed",items.some(i=>/wiper/i.test(i.position))?1:0,1,items.some(i=>/wiper/i.test(i.position)),"");if(s.type!=="plunger")add("Piston seal listed",items.some(i=>/piston/i.test(i.position))?1:0,1,items.some(i=>/piston/i.test(i.position)),"");
  const sl=SEALS[s.seal];add("Compound covers the minimum temperature, C",sl.min,s.tempMin,sl.min<=s.tempMin,"C");add("Compound covers the maximum temperature, C",sl.max,s.tempMax,sl.max>=s.tempMax,"C")}
 else if(kind==="tube"){const od=num("od"),w=(od-s.bore)/2;add("Wall against need, mm",w,g.wallReq,w>=g.wallReq,"mm")}
 else if(kind==="rod"){const d=num("diameter");add("Diameter matches the specification, mm",d,s.rod,d===s.rod,"mm")}
 return{checks:c,pass:c.length>0&&c.every(x=>x.ok),derived}}

/* drawings of designed parts */
function drawPart(kind,p,s){const W=560,H=kind==="seal"?Math.max(120,50+(p.items||[]).length*22):kind==="tube"||kind==="rod"?220:260,txt=(x,y,t,a)=>`<text x="${x}" y="${y}" ${a?`text-anchor="${a}"`:""}>${desc(String(t))}</text>`,dimH=(x1,x2,y,l)=>`<g class="dim"><path d="M${x1} ${y}H${x2}M${x1} ${y-4}v8M${x2} ${y-4}v8"/>${txt((x1+x2)/2,y-5,l,"middle")}</g>`,dimV=(x,y1,y2,l,left)=>`<g class="dim"><path d="M${x} ${y1}V${y2}M${x-4} ${y1}h8M${x-4} ${y2}h8"/>${left?txt(x-6,(y1+y2)/2+4,l,"end"):txt(x+6,(y1+y2)/2+4,l)}</g>`;
 let body="";
 if(kind==="gland"){const L=+p.length,k=Math.min(260/L,4),kv=Math.min(110/((+p.thread_d)/2),2),x0=150,y0=200,rR=s.rod/2*kv,rT=(+p.thread_d)/2*kv,rO=rT+4,le=+p.engagement*k,wL=(+(p.wiper&&p.wiper.L)||5)*k,wD=(p.wiper&&p.wiper.D?(p.wiper.D-s.rod)/2:4)*kv,sL=(+(p.rod_seal&&p.rod_seal.L)||8)*k,sD=(p.rod_seal&&p.rod_seal.D?(p.rod_seal.D-s.rod)/2:5)*kv,gw=(+p.guide_width||10)*k;
  body=`<g class="part"><rect x="${x0}" y="${y0-rO}" width="${L*k}" height="${rO-rR}"/><rect x="${x0+L*k-le}" y="${y0-rO}" width="${le}" height="${rO-rT+3}" fill="url(#hatchp)"/>
  <rect x="${x0+3*k}" y="${y0-rR-wD}" width="${wL}" height="${wD}" class="groove"/><rect x="${x0+6*k+wL}" y="${y0-rR-sD}" width="${sL}" height="${sD}" class="groove"/><rect x="${x0+9*k+wL+sL}" y="${y0-rR-2.5*kv}" width="${gw}" height="${2.5*kv}" class="groove"/></g>
  <path d="M${x0-20} ${y0}H${x0+L*k+20}" class="clp"/>${dimH(x0,x0+L*k,y0-rO-14,`length ${p.length}`)}${dimH(x0+L*k-le,x0+L*k,y0+20,`thread M${p.thread_d}x${p.thread_p}, engaged ${p.engagement}`)}${dimV(x0-14,y0-rR,y0,`rod ${s.rod}`,1)}${dimV(x0+L*k+14,y0-rT,y0,`${p.thread_d}`)}${txt(16,248,`Wiper ${p.wiper?p.wiper.D+" x "+p.wiper.L:""} · rod seal ${p.rod_seal?p.rod_seal.D+" x "+p.rod_seal.L:""} · guide ${p.guide_width} · ${MAT[p.material]?MAT[p.material].label:p.material}`)}`}
 else if(kind==="piston"){const w=+p.width,k=Math.min(240/w,6),x0=170,y0=190,R=s.bore/2*1.6,gd=+(p.seal&&p.seal.groove_d)||s.bore-10,gl=(+(p.seal&&p.seal.L)||20)*k,rr=s.rod/2*1.6;
  body=`<g class="part"><rect x="${x0}" y="${y0-R}" width="${w*k}" height="${R-rr*.6}"/><rect x="${x0+(w*k-gl)/2}" y="${y0-R}" width="${gl}" height="${(s.bore-gd)/2*1.6}" class="groove"/>${(p.wear_rings||[]).map((wr,i)=>`<rect x="${i?x0+w*k-3-wr*k:x0+3}" y="${y0-R}" width="${wr*k}" height="4" class="groove"/>`).join("")}</g>
  <path d="M${x0-30} ${y0}H${x0+w*k+30}" class="clp"/>${dimH(x0,x0+w*k,y0-R-14,`${p.width}`)}${dimV(x0-14,y0-R,y0,`bore ${s.bore}`,1)}${dimV(x0+w*k+24,y0-R+(s.bore-gd)/2*1.6,y0,`groove ${gd}`)}${txt(x0,y0+26,`Rod thread M${p.thread_d}x${p.thread_p} · ${MAT[p.material]?MAT[p.material].label:p.material}`)}`}
 else if(kind==="base"||kind==="rodEnd"){const R=(+p.eye_od)/2,cs0=+p.centre_to_shoulder,t0=+p.eye_width,k=Math.min(80/R,3,300/(R+cs0+t0)),cx=Math.max(110,R*k+80),cy=115,hb=(+p.housing_bore)/2,cs=+p.centre_to_shoulder,t=+p.eye_width;
  body=`<g class="part"><circle cx="${cx}" cy="${cy}" r="${R*k}"/><circle cx="${cx}" cy="${cy}" r="${hb*k}"/><path d="M${cx+R*k*.6} ${cy-R*k*.8}L${cx+cs*k} ${cy-R*k*.55}V${cy+R*k*.55}L${cx+R*k*.6} ${cy+R*k*.8}"/>
  <rect x="${cx+cs*k+60}" y="${cy-R*k}" width="${t*k}" height="${2*R*k}"/></g><path d="M${cx-R*k-15} ${cy}H${cx+cs*k+15}M${cx} ${cy-R*k-15}V${cy+R*k+15}" class="clp"/>
  ${dimH(cx,cx+cs*k,cy+R*k+22,`${cs}`)}${dimV(cx-R*k-14,cy-R*k,cy+R*k,`OD ${p.eye_od}`,1)}${dimH(cx+cs*k+60,cx+cs*k+60+t*k,cy-R*k-12,`width ${t}`)}${txt(16,248,`Housing bore ${p.housing_bore} · ${(kind==="base"?ENDS[s.baseEnd]:ENDS[s.rodEnd]).label}${+p.weld_throat?` · weld a${p.weld_throat}`:""} · ${MAT[p.material]?MAT[p.material].label:p.material}`)}`}
 else if(kind==="seal"){body=`${txt(20,30,"Seal kit")}${(p.items||[]).map((it,i)=>txt(20,58+i*22,`${it.position}: ${it.profile}, ${it.size}, ${it.compound||""}`)).join("")}`}
 else if(kind==="tube"){const L=+p.length,od=+p.od,k=Math.min(360/L,2.4),kv=Math.min(130/od,2.4),x0=110,y0=120,R=od/2*kv,r=s.bore/2*kv;
  body=`<g class="part"><rect x="${x0}" y="${y0-R}" width="${L*k}" height="${2*R}"/><path d="M${x0} ${y0-r}H${x0+L*k}M${x0} ${y0+r}H${x0+L*k}" class="hidden"/></g><path d="M${x0-15} ${y0}H${x0+L*k+15}" class="clp"/>${dimH(x0,x0+L*k,y0-R-14,`${p.length}`)}${dimV(x0+L*k+18,y0-R,y0+R,`OD ${od}`)}${dimV(x0-18,y0-r,y0+r,`ID ${s.bore}`,1)}${txt(x0,y0+R+34,`Honed bore H8 · ${MAT[p.material]?MAT[p.material].label:p.material}`)}`}
 else if(kind==="rod"){const L=+p.length,dd=+p.diameter,k=Math.min(380/L,2.4),kv=Math.min(70/dd,2.4),x0=110,y0=120,R=dd/2*kv;
  body=`<g class="part"><rect x="${x0}" y="${y0-R}" width="${L*k}" height="${2*R}"/><rect x="${x0+L*k-18}" y="${y0-R*.7}" width="18" height="${1.4*R}" class="groove"/></g><path d="M${x0-15} ${y0}H${x0+L*k+15}" class="clp"/>${dimH(x0,x0+L*k,y0-R-14,`${p.length}`)}${dimV(x0-18,y0-R,y0+R,`${dd} f7`,1)}${txt(x0,y0+R+34,`${MAT[p.material]?MAT[p.material].label:p.material} · chromed`)}`}
 else body=txt(20,40,`${kind}`);
 return`<svg class="pd" viewBox="0 0 ${W} ${H}" role="img" aria-label="Drawing of the ${desc(kind)}"><defs><pattern id="hatchp" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="#8a7a4a"/></pattern></defs>${body}</svg>`}

if(typeof module!=="undefined")module.exports={partBrief,checkPart,drawPart,forces,MAT,GE,PART_KIND};
