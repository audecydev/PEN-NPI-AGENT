/* ---------- hydraulic cylinder DFA and DFM data ---------- */
const DFA_RATE=0.11; // Rs a second, skilled assembly with a hoist
function DFA_PART(key,r){const s=r.s,g=r.g,heavy=kg=>kg>10?10:kg>2?2.5:0,seals=s.seal==="high"?7:5;
 const T={
  tube:{base:true,ab:360,ins:"place and hold",heavy:heavy(g.tubeKg||10),why:"Base part: welded to the base before assembly."},
  base:{ab:360,ins:"place",insS:0,handS:0,why:"Welded to the tube in manufacture, not an assembly step.",idea:"Already joined by welding; keep it one weldment."},
  rod:{moves:true,ab:360,ins:"crane and guide",heavy:heavy(g.rodKg||5),why:"Strokes in and out."},
  piston:{moves:true,ab:360,ins:"thread and torque",heavy:heavy(3),why:"Moves with the rod against the tube.",idea:"For bores up to 63 mm a piston turned on the rod removes a part and a torque step."},
  rodEnd:{ab:360,ins:"thread and torque",why:"Same steel, no relative motion once torqued.",idea:"Weld or forge the rod end on; removes a thread and a torque step, if service does not need it off."},
  gland:{sep:true,ab:360,ins:"thread and torque",heavy:heavy(4),insS:30,why:"Comes off to change rod seals."},
  seal:{mat:true,qty:seals,ab:360,ins:"fit seal",why:"Elastomer and PTFE, different from steel."},
  ports:{ab:360,ins:"place",insS:0,handS:0,why:"Bosses welded on in manufacture."}};
 return T[key]||null}
const DFM_RULE_RE=/^H(1[3-5]|2[0-6]|3\d|4[01])$/;
function DFM_CHECKS(r,add){const s=r.s,g=r.g,D=k=>(S.designs[k]&&S.designs[k].params)||{},nm=k=>(r.parts.find(p=>p.key===k)||{}).name||k;
 const ok=(c,part,check,val,msgFail,fix,lvl)=>add(part,check,val,c?"pass":(lvl||"fail"),c?"":msgFail,c?"":fix);
 // tube
 {const t=D("tube"),od=t.od||g.od,wall=(od-s.bore)/2,L=t.length||g.tubeLen;
  ok(L/s.bore<=20,nm("tube"),"Skive and burnish length to bore",(L/s.bore).toFixed(1),"Long bores need a longer skiving bar and lose straightness.","Check the skiving machine stroke; buy honed tube if beyond it.","warn");
  ok(wall/s.bore>=.06,nm("tube"),"Wall to bore for roller burnishing",(wall/s.bore).toFixed(3),"A thin wall bells out under the burnishing rollers.","Raise the wall or hone instead.","warn");
  ok(wall>=g.wallReq,nm("tube"),"Wall for pressure",`${wall.toFixed(1)} mm, ${g.wallReq} needed`,"The wall is under the Barlow need.","Raise the tube OD.")}
 // rod
 {const L=g.rodLen,d=s.rod;ok(L/d<=25,nm("rod"),"Grinding length to diameter",(L/d).toFixed(1),"A long thin rod whips in the grinder.","Grind with a steady rest, or buy ground and chromed bar.","warn");
  add(nm("rod"),"Chrome over induction hardening",s.rodFinish,s.rodFinish==="ih_chrome"?"pass":"info",s.rodFinish==="ih_chrome"?"":"Plain chrome dents on site machinery.","Specify induction hardened and chromed for construction.")}
 // gland
 {const p=D("gland");if(p.thread_p){const turns=(p.engagement||0)/p.thread_p;ok(turns>=6,nm("gland"),"Gland thread engagement",`${p.engagement} mm, ${turns.toFixed(1)} turns`,"Too few turns to carry the test pressure end load.","Lengthen the engagement.")}
  ok((p.guide_width||0)===0||p.guide_width>=.15*s.rod,nm("gland"),"Guide band width",(p.guide_width||"")+" mm","A narrow guide band wears on side load.","Wider band, or two bands.","warn")}
 // piston
 {const p=D("piston"),w=p.width||g.dead.piston;ok(w>=.4*s.bore,nm("piston"),"Piston width for guidance",`${w} mm, ${(w/s.bore).toFixed(2)} x bore`,"A narrow piston rocks and wears the bore.","At least 0.4 x bore, or add a wear band.","warn")}
 // base and ports
 {const b=D("base"),th=b.weld_throat||0,wall=(g.od-s.bore)/2;if(th)ok(th>=.7*wall,nm("base"),"Base weld throat",`${th} mm`,"The weld throat is under 0.7 x wall.","Deeper preparation for a full penetration weld.");
  ok(g.port2>=25,"Ports","Port boss clear of the base weld",`${g.port2} mm`,"The port boss sits in the heat zone of the base weld.","Move the boss at least 25 mm from the base weld.","warn")}
 add("Assembly","Test pressure",g.testP+" bar","info",`Proof test at ${g.testP} bar, 1.5 x working pressure.`,"")}
const DFA_KIND=n=>/rod end|eye|clevis/i.test(String(n))?"rodEnd":/port/i.test(String(n))?"ports":kindOf(n);
const DRAW_TITLE=()=>`Cylinder ${S.spec.bore}/${S.spec.rod} x ${S.spec.stroke}, ${S.spec.pressure} bar`;
