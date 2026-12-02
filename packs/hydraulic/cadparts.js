/* Hydraulic pack: CAD templates. Axis Z from the base pin (z = 0) to the rod end pin (z = closed length),
   cylinder retracted. Designed parts use the part design agent's parameters; other parts use the
   specification and the engine's estimates, and say so in their source.                                   */
const CAD_FEATURES={
 gland:{chamfer:{type:"number",min:0,max:3,desc:"outer face chamfer, mm"},spanner_holes:{type:"int",min:0,max:6,desc:"pin spanner holes in the outer face"},spanner_hole_d:{type:"number",min:3,max:10,desc:"spanner hole diameter, mm"}},
 piston:{chamfer:{type:"number",min:0,max:2,desc:"edge chamfer, mm"}},
 rod:{chamfer:{type:"number",min:0,max:3,desc:"rod end chamfer, mm"}},
 tube:{port_boss_d:{type:"number",min:14,max:45,desc:"port boss diameter, mm"}},
 base:{grease_hole_d:{type:"number",min:0,max:6,desc:"grease hole into the eye, 0 for none"}},
 rodEnd:{grease_hole_d:{type:"number",min:0,max:6,desc:"grease hole into the eye, 0 for none"},wrench_flats_af:{type:"number",min:0,max:120,desc:"spanner flats across the neck, mm across flats, 0 for none"}}};
const CAD_PAIRS=[["piston","tube"],["gland","tube"],["rod","gland"],["base","tube"],["rodEnd","gland"],["piston","gland"],["rodEnd","tube"]];
const STEEL="#9aa3ab",CHROME="#d7dde2",BRONZE="#b58a4c";
function cadKinds(){return["base","tube",...(S.spec.type==="plunger"?[]:["piston"]),"rod","gland","rodEnd"]}
const tparse=t=>{const m=String(t||"").match(/M(\d+)x([\d.]+)/);return m?{d:+m[1],p:+m[2]}:null};
function hydParams(kind){const s=S.spec,g=S.res.g,d=g.dead,des=S.designs[kind];if(des&&des.pass)return{p:des.params,source:"Designed by the part design agent"};
 const rs=rodSealHousing(s.rod),wp=wiperHousing(s.rod),ps=pistonSealHousing(s.bore);
 if(kind==="gland"){const t=tparse(glandThread(s.bore));const le=Math.ceil(.65*t.d);return{p:{thread_d:t.d,thread_p:t.p,engagement:le,length:Math.max(Math.round(d.gland),le+12),guide_width:Math.ceil(.5*s.rod),rod_seal:{D:s.rod+2*rs.S,L:rs.L},wiper:{D:s.rod+2*wp.S,L:wp.L}},source:"Estimated from the specification (carried over part)"}}
 if(kind==="piston"){const t=tparse(pistonThread(s))||{d:Math.max(10,s.rod-8),p:2};return{p:{width:Math.round(d.piston),seal:{groove_d:s.bore-2*ps.S,L:Math.min(ps.L,Math.round(d.piston)-6)},wear_rings:[],thread_d:t.d,thread_p:t.p},source:"Estimated from the specification (carried over part)"}}
 if(kind==="base"||kind==="rodEnd"){const ge=GE[s.pin],end=kind==="base"?s.baseEnd:s.rodEnd,hb=end==="sph"&&ge?ge.D:s.pin+5,od=hb+16;return{p:{eye_od:end==="flange"?g.od+40:od,eye_width:end==="sph"&&ge?ge.B:s.pin+10,housing_bore:end==="trunnion"?s.bore:hb,centre_to_shoulder:Math.round(kind==="base"?d.base:d.rodEnd),trunnion_pin_d:s.pin,bolt_count:4,bolt_d:12},source:"Estimated from the specification (carried over part)"}}
 if(kind==="tube")return{p:{od:g.od},source:des?"Designed by the part design agent":"From the specification"};
 if(kind==="rod")return{p:{diameter:s.rod},source:des?"Designed by the part design agent":"From the specification"};
 return null}
function chamferTop(profile,ch){if(!ch)return profile;const out=[];for(const [r,z] of profile){out.push([r,z])}const top=Math.max(...profile.map(p=>p[1])),rmax=Math.max(...profile.map(p=>p[0]));const i=out.findIndex(([r,z])=>r===rmax&&z===top);if(i<0)return out;out.splice(i,1,[rmax,top-ch],[rmax-ch,top]);return out}
function cadPartDef(kind,f){f=f||{};const s=S.spec,g=S.res.g,d=g.dead,L=g.closed,P=k=>hydParams(k).p,gl=P("gland"),pi=s.type==="plunger"?null:P("piston"),re=P("rodEnd"),ba=P("base");
 const zT0=d.base-8,zG1=L-d.rodEnd,zG0=zG1-gl.length,le=Math.min(gl.engagement,gl.length-2),zT1=zG0+le,Lt=Math.max(20,zT1-zT0),zP0=d.base+d.cushion/2+.5,pw=pi?pi.width:6,zR0=zG1+3,src=hydParams(kind).source;
 if(kind==="tube"){const od=P("tube").od,cb=gl.thread_d+.2,pd=PORTS[s.port].d,boss=f.port_boss_d||pd+12,wall=(od-s.bore)/2,ports=s.type==="double"?[10+boss/2+d.cushion,Lt-le-boss/2-4]:[Lt-le-boss/2-4];
  const ops=[{op:"revolve",profile:[[s.bore/2,0],[od/2,0],[od/2,Lt],[Math.min(cb/2,od/2-1),Lt],[Math.min(cb/2,od/2-1),Lt-le],[s.bore/2,Lt-le]]}];
  for(const z of ports){ops.push({op:"cyl",d:boss,h:12,axis:"x",at:[od/2+3,0,z]});ops.push({op:"cyl",d:pd,h:wall+20,axis:"x",mode:"cut",at:[s.bore/2+(wall+20)/2-1,0,z]})}
  return{name:"Cylinder tube",ops,at:[0,0,zT0],color:STEEL,density:7.85,source:src,params:{od,length:Math.round(Lt),counterbore:cb,ports:ports.map(Math.round)}}}
 if(kind==="gland"){const ri=s.rod/2+.15,fl=Math.min(g.od/2,gl.thread_d/2+4),len=gl.length,wpL=(gl.wiper&&gl.wiper.L)||5,wpD=(gl.wiper&&gl.wiper.D)||s.rod+8,rsL=(gl.rod_seal&&gl.rod_seal.L)||8,rsD=(gl.rod_seal&&gl.rod_seal.D)||s.rod+10;
  const ops=[{op:"revolve",profile:chamferTop([[ri,0],[gl.thread_d/2-.1,0],[gl.thread_d/2-.1,le],[fl,le],[fl,len],[ri,len]],f.chamfer)},
   {op:"revolve",mode:"cut",profile:[[s.rod/2,len-3-wpL],[wpD/2,len-3-wpL],[wpD/2,len-3],[s.rod/2,len-3]]},
   {op:"revolve",mode:"cut",profile:[[s.rod/2,len-6-wpL-rsL],[rsD/2,len-6-wpL-rsL],[rsD/2,len-6-wpL],[s.rod/2,len-6-wpL]]}];
  const n=f.spanner_holes||0,hd=f.spanner_hole_d||5,rr=(Math.max(rsD/2,wpD/2)+fl)/2;for(let i=0;i<n;i++){const a=2*Math.PI*i/n;ops.push({op:"cyl",mode:"cut",d:hd,h:8,axis:"z",at:[rr*Math.cos(a),rr*Math.sin(a),len-3]})}
  return{name:"Gland",ops,at:[0,0,zG0],color:BRONZE,density:7.85,source:src,params:gl}}
 if(kind==="piston"){const R=s.bore/2-.15,ri=pi.thread_d/2+.15,w=pi.width,gd=(pi.seal&&pi.seal.groove_d)||s.bore-10,gL=Math.min((pi.seal&&pi.seal.L)||20,w-4),ch=f.chamfer||0;
  const ops=[{op:"revolve",profile:ch?[[ri,0],[R-ch,0],[R,ch],[R,w-ch],[R-ch,w],[ri,w]]:[[ri,0],[R,0],[R,w],[ri,w]]},{op:"revolve",mode:"cut",profile:[[gd/2,(w-gL)/2],[R+1,(w-gL)/2],[R+1,(w+gL)/2],[gd/2,(w+gL)/2]]}];
  (pi.wear_rings||[]).forEach((wr,i)=>{const z0=i?w-1.5-wr:1.5;if(z0>=0&&z0+wr<=w)ops.push({op:"revolve",mode:"cut",profile:[[R-2.5,z0],[R+1,z0],[R+1,z0+wr],[R-2.5,z0+wr]]})});
  return{name:"Piston",ops,at:[0,0,zP0],color:STEEL,density:7.85,source:src,params:pi}}
 if(kind==="rod"){const rr=P("rod").diameter/2,Lr=zR0-zP0,td=pi?pi.thread_d/2:rr,ch=Math.min(f.chamfer||0,rr-1);
  const prof=pi?[[0,0],[td,0],[td,pw],[rr,pw],[rr,Lr-ch],[rr-ch,Lr],[0,Lr]]:[[0,0],[rr,0],[rr,Lr-ch],[rr-ch,Lr],[0,Lr]];
  return{name:s.type==="plunger"?"Plunger":"Piston rod",ops:[{op:"revolve",profile:prof}],at:[0,0,zP0],color:CHROME,density:7.85,source:src,params:{diameter:rr*2,length:Math.round(Lr)}}}
 if(kind==="rodEnd"||kind==="base"){const p=kind==="base"?ba:re,end=kind==="base"?s.baseEnd:s.rodEnd,zc=kind==="base"?0:L,dir=kind==="base"?1:-1,eo=p.eye_od,ew=p.eye_width,hb=p.housing_bore,ops=[];
  const neckR=kind==="base"?g.od/2:Math.min(s.rod/2+6,eo/2-2),z0=kind==="base"?eo*.3:zR0,z1=kind==="base"?d.base-8:L-eo*.3;
  if(end==="thread"&&kind==="rodEnd"){ops.push({op:"revolve",profile:[[0,zR0],[s.rod/2+5,zR0],[s.rod/2+5,zR0+12],[s.rod/2*.85,zR0+12],[s.rod/2*.85,L],[0,L]]})}
  else if(end==="trunnion"){ops.push({op:"revolve",profile:[[0,-eo/2],[g.od/2+5,-eo/2],[g.od/2+5,d.base-8],[0,d.base-8]]});const tp=p.trunnion_pin_d||s.pin;ops.push({op:"cyl",d:tp,h:g.od+10+2*ew,axis:"x",at:[0,0,0]})}
  else if(end==="flange"){ops.push({op:"revolve",profile:[[0,-ew],[eo/2,-ew],[eo/2,0],[g.od/2,0],[g.od/2,d.base-8],[0,d.base-8]]});const n=p.bolt_count||4,bd=(p.bolt_d||12)+1,pcd=(eo/2+g.od/2)/2;for(let i=0;i<n;i++){const a=2*Math.PI*i/n+Math.PI/n;ops.push({op:"cyl",mode:"cut",d:bd,h:ew+4,axis:"z",at:[pcd*Math.cos(a),pcd*Math.sin(a),-ew/2]})}}
  else{const [za,zb]=dir>0?[z0,z1]:[z0,z1];ops.push({op:"revolve",profile:[[0,Math.min(za,zb)],[neckR,Math.min(za,zb)],[neckR,Math.max(za,zb)],[0,Math.max(za,zb)]]});
   const wide=end==="clevis"?ew*2+s.pin*.6:ew;ops.push({op:"cyl",d:eo,h:wide,axis:"y",at:[0,0,zc]});
   if(end==="clevis")ops.push({op:"box",mode:"cut",size:[eo+2,s.pin*.6+1,eo*.75],at:[0,0,zc+dir*-eo*.12+(kind==="base"?-eo*.2:eo*.2)]});
   ops.push({op:"cyl",mode:"cut",d:end==="crosstube"?hb:hb,h:wide+2,axis:"y",at:[0,0,zc]});
   if(f.grease_hole_d)ops.push({op:"cyl",mode:"cut",d:f.grease_hole_d,h:(eo-hb)/2+2,axis:"z",at:[0,0,zc-dir*(eo/2+hb/2)/2]});
   if(kind==="rodEnd"&&f.wrench_flats_af&&f.wrench_flats_af<neckR*2){const af=f.wrench_flats_af,fz=(z0+z1)/2,fl=Math.max(6,(z1-z0)*.5);for(const sx of [1,-1])ops.push({op:"box",mode:"cut",size:[neckR,neckR*3,fl],at:[sx*(af/2+neckR/2),0,fz]})}}
  if(kind==="base")ops.push({op:"revolve",profile:[[0,d.base-8],[s.bore/2-.25,d.base-8],[s.bore/2-.25,d.base],[0,d.base]]});
  return{name:kind==="base"?"Base":"Rod end",ops,at:[0,0,0],color:STEEL,density:7.85,source:hydParams(kind).source,params:p}}
 return null}
