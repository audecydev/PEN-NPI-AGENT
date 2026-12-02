/* ---------- pen DFA and DFM data ---------- */
const DFA_RATE=0.07; // Rs a second, manual assembly with overhead
// Three questions per part: moves against parts already in, needs another material, must be separate for assembly or service
function DFA_PART(key,r){const s=r.s,metal=MATS[s.mat].metal;
 const T={
  barrel:{base:true,ab:360,ins:"place",why:"Base part: everything goes into it."},
  refill:{mat:true,sep:true,ab:360,ins:"place",why:"Bought out ink system, replaced in service."},
  nib:{mat:true,ab:540,ins:"press",small:true,why:"Nib steel or gold, different from the body."},
  spring:{moves:true,ab:720,ins:"place",small:true,why:"Flexes on every click.",idea:"Mould a plastic spring finger into the push button where click life allows."},
  plunger:{moves:true,ab:540,ins:"snap",why:"Slides and rotates on every click."},
  knob:{moves:true,ab:360,ins:"snap",why:"Turns to advance the refill."},
  nose:{sep:true,ab:360,ins:"screw in",why:"Unscrews to change the refill."},
  cap:{sep:true,ab:360,ins:"place",why:"Comes off to write."},
  clip:{mat:metal,ab:540,ins:metal?"press":"snap",why:metal?"Spring steel for retention.":"Plastic body: a moulded clip can do the job.",idea:"Mould the clip into the barrel or cap; drops a part and a press step."},
  grip:{mat:true,ab:360,ins:"press",why:"Soft material on a hard body.",idea:"Overmould the grip in a two shot tool; removes a press on step."},
  magnet:{mat:true,qty:2,ab:720,ins:"press",small:true,why:"Magnets cannot be the body material."}};
 const d=T[key];if(!d)return null;
 if(key==="clip"&&!d.mat)d.idea=T.clip.idea;
 if(key==="nose"&&s.mech==="capless")d.why="Unscrews to fit cartridges.";
 return d}
const DFM_RULE_RE=/^P(0[4-7]|2\d|3[0-2]|4\d)$/;
function DFM_CHECKS(r,add){const s=r.s,g=r.g,metal=MATS[s.mat].metal,D=k=>(S.designs[k]&&S.designs[k].params)||{},has=k=>r.parts.some(p=>p.key===k),nm=k=>(r.parts.find(p=>p.key===k)||{}).name||k;
 const ok=(c,part,check,val,msgFail,fix,lvl)=>add(part,check,val,c?"pass":(lvl||"fail"),c?"":msgFail,c?"":fix);
 // barrel
 {const b=D("barrel"),od=b.od||g.od,bore=b.bore||g.bore,L=b.length||g.barrelLen,w=(od-bore)/2;
  if(metal){ok(w>=.5,nm("barrel"),"Turned wall, chatter",w.toFixed(2)+" mm","A turned wall under 0.5 mm chatters and distorts.","Use drawn tube or raise the OD.","warn");
   ok(L/bore<=12,nm("barrel"),"Bore depth to diameter",(L/bore).toFixed(1),"A bore deeper than 12 diameters needs gun drilling.","Start from drawn tube; machine the ends only.","warn")}
  else{ok(w>=.8&&w<=3,nm("barrel"),"Moulded wall 0.8 to 3 mm",w.toFixed(2)+" mm",w<.8?"Too thin to fill the length.":"A thick wall sinks and cycles slowly.",w<.8?"Raise the OD or use a higher flow grade.":"Core out the wall or reduce the OD.");
   ok((b.draft_deg??1)>=.5,nm("barrel"),"Draft on the core",(b.draft_deg??1)+"°","Without draft the barrel sticks on the core pin.","Give the bore 0.5 to 1° draft from the parting end.");
   ok(L/bore<=15,nm("barrel"),"Core pin length to diameter",(L/bore).toFixed(1),"A long thin core pin deflects and the wall goes uneven.","Core from both ends, or support the pin at the far end.","warn")}
  if(b.thread_p)ok((b.thread_len||0)>=3*b.thread_p,nm("barrel"),"Thread engagement",`${b.thread_len} mm, ${(b.thread_len/b.thread_p).toFixed(1)} turns`,"Under three turns the nose loosens in service.","Lengthen the thread to three full turns.")}
 // nose
 if(has("nose")){const n=D("nose"),hole=n.tip_hole_d||g.tipDia+.15,wall=n.wall||(metal?.5:.8);
  ok(hole-g.tipDia>=.08&&hole-g.tipDia<=.3,nm("nose"),"Tip hole clearance",(hole-g.tipDia).toFixed(2)+" mm","The tip either binds or wobbles in the hole.","Hole 0.1 to 0.2 mm over the tip diameter.","warn");
  ok(wall>=(metal?.4:.7),nm("nose"),"Cone wall at the tip",wall+" mm","The cone tip is too thin to make reliably.","Raise the tip OD or shorten the cone.")}
 // clip
 if(has("clip")){const c=D("clip"),t=c.thickness||(metal?.5:1.2),L=c.length||40;
  ok(L/t<=90,nm("clip"),"Clip slenderness",(L/t).toFixed(0),"A long thin clip takes a set and loses its grip.","Thicken the strip or add a stiffening rib.","warn");
  add(nm("clip"),"Bend radius","1 x thickness","info","Progressive die, bend radius at least the strip thickness in half hard SS 301.","")}
 // spring
 if(has("spring")){const p=D("spring"),d=p.wire_d||.3,Dm=p.mean_d||g.tipDia+.6,C=Dm/d,fl=p.free_len||9;
  ok(C>=4&&C<=12,nm("spring"),"Spring index 4 to 12",C.toFixed(1),"Outside 4 to 12 the coiler cannot hold tolerance.","Change wire or mean diameter.");
  ok(fl/Dm<=4,nm("spring"),"Slenderness, buckling",(fl/Dm).toFixed(1),"A slender spring buckles unless guided.","It is guided by the refill tip; confirm the clearance.","warn")}
 // cap
 if(has("cap")){const c=D("cap"),v=c.vent_area_mm2??(s.child?4:0);
  ok(!s.child||v>=3.4,nm("cap"),"Cap vent, ISO 11540",v+" mm²","A child's cap must pass air if swallowed.","Vent of at least 3.4 mm² through the cap.");
  ok(!(c.snap_thickness)||c.snap_thickness>=.6,nm("cap"),"Snap bead thickness",(c.snap_thickness||"")+" mm","A thin snap bead breaks on the first removals.","Thicken the bead to 0.6 mm or more.","warn")}
 // grip
 if(has("grip")){const p=D("grip"),t=p.thickness||1.2;ok(t>=1,nm("grip"),"Grip thickness for moulding",t+" mm","A thin grip tears when pressed on.","1 mm or more, or overmould it.","warn")}
 // process
 add("Assembly","Process route",g.process,"info",`Route: ${g.process}.`,"")}
const DFA_KIND=n=>kindOf(n)||(/refill|cartridge|ink/i.test(n)?"refill":/nib|tip/i.test(n)?"nib":/magnet/i.test(n)?"magnet":null);
const DRAW_TITLE=()=>penTitle(S.spec);
