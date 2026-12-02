/* Pen pack: CAD templates. Axis Z from the writing tip (z = 0) to the rear, refill retracted. */
const CAD_FEATURES={
 barrel:{chamfer:{type:"number",min:0,max:.5,desc:"rear edge chamfer, mm"},anti_roll_flats:{type:"int",min:0,max:6,desc:"anti roll flats around the barrel, 0 or 3 to 6"}},
 nose:{grip_grooves:{type:"int",min:0,max:8,desc:"grip grooves on the cone"}},
 cap:{vent_hole_d:{type:"number",min:0,max:3,desc:"vent hole in the cap end, mm (children's caps need one)"}},
 clip:{ball_end:{type:"bool",desc:"rounded ball at the clip tip"}},
 plunger:{chamfer:{type:"number",min:0,max:.5,desc:"button edge chamfer, mm"}}};
const CAD_PAIRS=[["refill","nose"],["refill","barrel"],["spring","refill"],["spring","nose"],["plunger","refill"],["plunger","barrel"],["cap","nose"],["cap","barrel"],["clip","barrel"],["grip","barrel"],["knob","barrel"],["nose","barrel"],["clip","cap"]];
const KIND_COLOR={barrel:"#8f98a3",nose:"#7d858f",cap:"#8f98a3",plunger:"#3c3f44",knob:"#7d858f",clip:"#c9ccd0",spring:"#b9a46a",grip:"#2f3236"};
const INK_COLOR={Blue:"#2a4fb0",Black:"#222",Red:"#b02a2a",Green:"#2a8a4a"};
function cadKinds(){const s=S.spec,mc=MECHS[s.mech];return["nose","barrel","refill",...(["click","multi","capless"].includes(s.mech)?["spring","plunger"]:[]),...(s.mech==="twist"?["knob"]:[]),...(mc.capped?["cap"]:[]),...(s.clip?["clip"]:[]),...(s.grip==="rubber"?["grip"]:[])]}
function penParams(kind){const s=S.spec,g=S.res.g,des=S.designs[kind],metal=MATS[s.mat].metal;if(des&&des.pass)return{p:des.params,source:"Designed by the part design agent"};const est="Estimated from the specification";
 if(kind==="barrel")return{p:{od:g.od,bore:g.bore,length:g.barrelLen,thread_len:4,thread_p:.5,draft_deg:metal?0:.5,material:s.mat},source:est};
 if(kind==="nose")return{p:{length:g.nose,tip_hole_d:Math.round((g.tipDia+.15)*100)/100,tip_od:Math.max(g.tipDia+1.8,4.2),thread_len:4,thread_p:.5,wall:metal?.4:.7,material:s.mat},source:est};
 if(kind==="spring")return{p:{wire_d:.35,mean_d:Math.round((g.tipDia+.25+.35)*100)/100,active_coils:8,free_len:9,travel:g.travel,material:"music"},source:est};
 if(kind==="plunger")return{p:{od:Math.round((g.bore-.3)*100)/100,length:22,travel:g.travel,material:"pom"},source:est};
 if(kind==="knob")return{p:{od:g.od,length:18,travel:6,material:s.mat},source:est};
 if(kind==="cap")return{p:{length:g.capLen||42,inner_d:Math.round((g.od+.15)*100)/100,wall:metal?.5:.9,snap_beam_len:6,snap_thickness:.8,snap_deflection:.2,vent_area_mm2:s.child?3.5:0,material:s.mat},source:est};
 if(kind==="clip")return{p:{length:40,width:3.5,thickness:metal?.5:1.6,deflection:2,gap:.3,material:metal?"sst_spring":"pc"},source:est};
 if(kind==="grip")return{p:{thickness:1.2,length:32,material:"tpe"},source:est};
 if(kind==="refill")return{p:{format:s.refill,dia:g.refillDia,length:g.refillLen,tip_dia:g.tipDia},source:"Bought out, catalogue dimensions"};
 return null}
function cadPartDef(kind,f){f=f||{};const s=S.spec,g=S.res.g,P=k=>penParams(k).p,no=P("nose"),ba=P("barrel"),L=no.length,BL=ba.length,od=ba.od,bore=ba.bore,zR=L+BL,dia=g.refillDia,td=g.tipDia,hasSpring=cadKinds().includes("spring"),sp=hasSpring?P("spring"):null;
 const pocket=hasSpring?(sp.mean_d+sp.wire_d)/2+.2:td/2+.25,shoulder=13.6,src=penParams(kind).source,dens=k=>(PMAT[(P(k)||{}).material]||{rho:1.1}).rho;
 if(kind==="nose"){const th=no.tip_hole_d/2,tl=no.thread_len,ops=[{op:"revolve",profile:[[th,0],[no.tip_od/2,0],[od/2,.75*L],[od/2,L],[bore/2-.05,L],[bore/2-.05,L+tl],[dia/2+.15,L+tl],[dia/2+.15,shoulder],[pocket,shoulder],[pocket,3],[th,3]]}];
  const n=f.grip_grooves||0;for(let i=0;i<n;i++){const z=4+i*((.7*L-4)/Math.max(1,n)),r=no.tip_od/2+(od/2-no.tip_od/2)*(z/(.75*L));ops.push({op:"revolve",mode:"cut",profile:[[r-.25,z],[r+1,z],[r+1,z+.6],[r-.25,z+.6]]})}
  return{name:"Nose cone",ops,at:[0,0,0],color:KIND_COLOR.nose,density:dens("nose"),source:src,params:no}}
 if(kind==="barrel"){const ch=f.chamfer||0,ops=[{op:"revolve",profile:ch?[[bore/2,0],[od/2,0],[od/2,BL-ch],[od/2-ch,BL],[bore/2,BL]]:[[bore/2,0],[od/2,0],[od/2,BL],[bore/2,BL]]}];
  const n=f.anti_roll_flats||0;if(n>=3){const fl=Math.min(.25,(od-bore)/2*.4);for(let i=0;i<n;i++){const a=2*Math.PI*i/n,d=od/2-fl+5;ops.push({op:"box",mode:"cut",size:[10,od*2,BL*.6],at:[d*Math.cos(a),d*Math.sin(a),BL*.45]}) }}
  return{name:"Barrel",ops,at:[0,0,L],color:KIND_COLOR.barrel,density:dens("barrel"),source:src,params:ba}}
 if(kind==="refill"){const z0=1.5,len=g.refillLen;return{name:`Refill ${s.refill}`,ops:[{op:"revolve",profile:[[0,z0],[td/2*.55,z0],[td/2,z0+1.2],[td/2,shoulder+.1],[dia/2,shoulder+.6],[dia/2,z0+len],[0,z0+len]]}],at:[0,0,0],color:INK_COLOR[s.color]||"#2a4fb0",density:1.4,source:src,params:P("refill")}}
 if(kind==="spring"){const ri=(sp.mean_d-sp.wire_d)/2,ro=(sp.mean_d+sp.wire_d)/2;return{name:"Click spring",ops:[{op:"revolve",profile:[[ri,3.1],[ro,3.1],[ro,3.1+sp.free_len],[ri,3.1+sp.free_len]]}],at:[0,0,0],color:KIND_COLOR.spring,density:7.85*.35,source:src,params:sp}}
 if(kind==="plunger"){const pl=P("plunger"),ch=f.chamfer||0,ins=10,r=pl.od/2,top=zR+g.rear;return{name:"Push button and cam",ops:[{op:"revolve",profile:ch?[[0,zR-ins],[r,zR-ins],[r,top-ch],[r-ch,top],[0,top]]:[[0,zR-ins],[r,zR-ins],[r,top],[0,top]]}],at:[0,0,0],color:KIND_COLOR.plunger,density:1.41,source:src,params:pl}}
 if(kind==="knob"){const kn=P("knob");return{name:"Twist knob",ops:[{op:"revolve",profile:[[0,zR-6],[bore/2-.05,zR-6],[bore/2-.05,zR],[kn.od/2,zR],[kn.od/2,zR+kn.length],[0,zR+kn.length]]}],at:[0,0,0],color:KIND_COLOR.knob,density:dens("knob"),source:src,params:kn}}
 if(kind==="cap"){const cp=P("cap"),ri=cp.inner_d/2,ro=ri+cp.wall,z0=-3,z1=z0+cp.length,ops=[{op:"revolve",profile:[[0,z0-1],[ro,z0-1],[ro,z1],[ri,z1],[ri,z0],[0,z0]]}];if(f.vent_hole_d)ops.push({op:"cyl",mode:"cut",d:f.vent_hole_d,h:4,axis:"z",at:[0,0,z0-.5]});
  return{name:"Cap",ops,at:[0,0,0],color:KIND_COLOR.cap,density:dens("cap"),source:src,params:cp}}
 if(kind==="clip"){const c=P("clip"),t=c.thickness,ring=MECHS[s.mech].capped?null:true,zt=zR-1,ops=[{op:"revolve",profile:[[od/2,zt-6],[od/2+t,zt-6],[od/2+t,zt],[od/2,zt]]},{op:"extrude",plane:"xz",polygon:[[od/2+t-.01,zt-6],[od/2+c.gap+t,zt-6],[od/2+c.gap+t,zt-6-c.length],[od/2+c.gap,zt-6-c.length],[od/2+c.gap,zt-6.5],[od/2+t-.01,zt-6.5]],thickness:c.width,offset:0}];
  if(f.ball_end)ops.push({op:"cyl",d:1.6,h:c.width,axis:"y",at:[od/2+c.gap+t/2,0,zt-6-c.length]});
  return{name:"Clip",ops,at:[0,0,0],color:KIND_COLOR.clip,density:dens("clip"),source:src,params:c}}
 if(kind==="grip"){const gp=P("grip");return{name:"Grip sleeve",ops:[{op:"revolve",profile:[[od/2,L+3],[od/2+gp.thickness,L+3],[od/2+gp.thickness,L+3+gp.length],[od/2,L+3+gp.length]]}],at:[0,0,0],color:KIND_COLOR.grip,density:1.1,source:src,params:gp}}
 return null}
