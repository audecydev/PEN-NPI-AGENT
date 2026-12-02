/* ================= CAD =================
   A part is a list of solid operations in millimetres, Z along the product axis:
     {op:"revolve", profile:[[r,z],...], mode}            closed profile in the r-z half plane, revolved about Z
     {op:"cyl", d, h, at:[x,y,z], axis:"x"|"y"|"z", mode}  cylinder centred at "at"
     {op:"box", size:[x,y,z], at:[x,y,z], mode}           box centred at "at"
     {op:"extrude", plane:"xy"|"xz"|"yz", polygon:[[a,b],...], thickness, offset, mode}  prism centred on the plane at offset
   mode is "add" (default) or "cut". The same list builds the live model here (JSCAD) and the exact
   STEP model in CadQuery (tools/step.py, through server.mjs), so both describe one geometry.        */
const CADLIB={jscad:"https://cdn.jsdelivr.net/npm/@jscad/modeling@2.13.0/dist/jscad-modeling.min.js",three:"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js"};
let cadLoading=null;
function loadScript(src){return new Promise((ok,bad)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>bad(new Error("Could not load "+src));document.head.appendChild(s)})}
const loadLib=(local,cdn)=>A.avail.vendor?loadScript(apiUrl("vendor/"+local)).catch(()=>loadScript(cdn)):loadScript(cdn);
function loadCad(){if(!cadLoading)cadLoading=Promise.all([window.jscadModeling?0:loadLib("jscad-modeling.min.js",CADLIB.jscad),window.THREE?0:loadLib("three.min.js",CADLIB.three)]).then(()=>({J:window.jscadModeling,T:window.THREE}));return cadLoading}
Object.assign(S,{cad:{},cadAsm:null});

function cleanProfile(pts){const out=[];for(const [r0,z] of pts){const r=Math.max(0,r0);const l=out[out.length-1];if(!l||Math.abs(l[0]-r)>1e-6||Math.abs(l[1]-z)>1e-6)out.push([r,z])}const f=out[0],l=out[out.length-1];if(out.length>1&&Math.abs(f[0]-l[0])<1e-6&&Math.abs(f[1]-l[1])<1e-6)out.pop();return out}
function opSolid(J,o){const P=J.primitives,E=J.extrusions,X=J.transforms,seg=72;
 if(o.op==="revolve"){const pts=cleanProfile(o.profile);return E.extrudeRotate({segments:seg},P.polygon({points:pts}))}
 if(o.op==="cyl"){let c=P.cylinder({radius:o.d/2,height:o.h,segments:Math.max(24,Math.min(seg,Math.round(o.d*3)))});if(o.axis==="x")c=X.rotateY(Math.PI/2,c);else if(o.axis==="y")c=X.rotateX(Math.PI/2,c);return X.translate(o.at||[0,0,0],c)}
 if(o.op==="box")return P.cuboid({size:o.size,center:o.at||[0,0,0]});
 if(o.op==="extrude"){let pts=o.polygon.map(([a,b])=>[a,b]);let ar=0;for(let i=0;i<pts.length;i++){const [a1,b1]=pts[i],[a2,b2]=pts[(i+1)%pts.length];ar+=a1*b2-a2*b1}if(ar<0)pts=pts.reverse();let g=E.extrudeLinear({height:o.thickness},P.polygon({points:pts}));g=X.translate([0,0,-o.thickness/2],g);
  if(o.plane==="xz"){g=X.rotateX(Math.PI/2,g);g=X.translate([0,o.offset||0,0],g)}else if(o.plane==="yz"){g=X.rotateZ(Math.PI/2,X.rotateX(Math.PI/2,g));g=X.translate([o.offset||0,0,0],g)}else g=X.translate([0,0,o.offset||0],g);return g}
 throw new Error("Unknown CAD op "+o.op)}
const GEOM_CACHE=new Map();
function partGeom(J,def){const key=JSON.stringify([def.ops,def.at]);if(GEOM_CACHE.has(key))return GEOM_CACHE.get(key);const g=partGeom0(J,def);if(GEOM_CACHE.size>200)GEOM_CACHE.clear();GEOM_CACHE.set(key,g);return g}
function partGeom0(J,def){let solid=null;for(const o of def.ops){const g=opSolid(J,o);if(o.mode==="cut"){if(solid)solid=J.booleans.subtract(solid,g)}else solid=solid?J.booleans.union(solid,g):g}
 return def.at&&solid?J.transforms.translate(def.at,solid):solid}
function geomStats(J,g,density){const v=Math.abs(J.measurements.measureVolume(g)),bb=J.measurements.measureBoundingBox(g);return{volume_cm3:Math.round(v/10)/100,mass_g:Math.round(v*(density||7.85)/100)/10,bbox_mm:bb[1].map((x,i)=>Math.round((x-bb[0][i])*10)/10)}}
function interfere(J,a,b){const i=J.booleans.intersect(a,b);const v=Math.abs(J.measurements.measureVolume(i));return Math.round(v*10)/10}

/* exports */
function toSTL(J,items){const L=["solid audecy"];for(const {g} of items){for(const poly of J.geometries.geom3.toPolygons(g)){const v=poly.vertices;for(let k=1;k<v.length-1;k++){const a=v[0],b=v[k],c=v[k+1],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n)||1;
  L.push(` facet normal ${(n[0]/l).toFixed(5)} ${(n[1]/l).toFixed(5)} ${(n[2]/l).toFixed(5)}`,"  outer loop",...[a,b,c].map(p=>`   vertex ${p[0].toFixed(4)} ${p[1].toFixed(4)} ${p[2].toFixed(4)}`),"  endloop"," endfacet")}}}L.push("endsolid audecy");return L.join("\n")}
function toDXF(defs,title){const E=[],line=(x1,y1,x2,y2,layer)=>E.push("0","LINE","8",layer||"OUTLINE","10",x1.toFixed(3),"20",y1.toFixed(3),"30","0","11",x2.toFixed(3),"21",y2.toFixed(3),"31","0"),text=(x,y,h,t)=>E.push("0","TEXT","8","TEXT","10",x.toFixed(3),"20",y.toFixed(3),"30","0","40",String(h),"1",t);
 let zmin=Infinity,zmax=-Infinity,rmax=0;
 for(const d of defs){const dz=(d.at||[0,0,0])[2];for(const o of d.ops){if(o.op!=="revolve")continue;const p=o.profile.map(([r,z])=>[r,z+dz]);for(const s of [1,-1])for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];line(a[1],s*a[0],b[1],s*b[0],o.mode==="cut"?"CUT":"OUTLINE")}for(const [r,z] of p){zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);rmax=Math.max(rmax,r)}}}
 if(isFinite(zmin)){line(zmin-10,0,zmax+10,0,"CENTRE");text(zmin,-rmax-12,4,title||"Audecy NPI");text(zmin,-rmax-20,3,"Section through the axis, mm. Generated, check before release.")}
 return["0","SECTION","2","HEADER","9","$INSUNITS","70","4","0","ENDSEC","0","SECTION","2","ENTITIES",...E,"0","ENDSEC","0","EOF"].join("\n")}
function toCadQuery(defs,name){const data=JSON.stringify({name,parts:defs.map(d=>({name:d.name,ops:d.ops,at:d.at||[0,0,0],color:d.color||"#b0b0b0"}))}).replace(/\\/g,"\\\\").replace(/'/g,"\\'");
 return`# CadQuery script generated by the Audecy NPI CAD agent: ${name}
# pip install cadquery ; python this_file.py  ->  writes ${name}.step
import json
import cadquery as cq

DATA = json.loads('${data}')

def clean(pts):
    out = []
    for p in pts:
        p = (round(max(0.0, float(p[0])), 6), round(float(p[1]), 6))
        if not out or abs(out[-1][0] - p[0]) > 1e-6 or abs(out[-1][1] - p[1]) > 1e-6: out.append(p)
    if len(out) > 1 and abs(out[0][0] - out[-1][0]) < 1e-6 and abs(out[0][1] - out[-1][1]) < 1e-6: out.pop()
    return out

def solid(o):
    if o["op"] == "revolve":
        return cq.Workplane("XZ").polyline(clean(o["profile"])).close().revolve(360, (0, 0, 0), (0, 1, 0))
    if o["op"] == "cyl":
        w = cq.Workplane("XY").cylinder(o["h"], o["d"] / 2)
        if o.get("axis") == "x": w = w.rotate((0, 0, 0), (0, 1, 0), 90)
        elif o.get("axis") == "y": w = w.rotate((0, 0, 0), (1, 0, 0), 90)
        return w.translate(tuple(o.get("at", [0, 0, 0])))
    if o["op"] == "box":
        return cq.Workplane("XY").box(*o["size"]).translate(tuple(o.get("at", [0, 0, 0])))
    if o["op"] == "extrude":
        t, off, pl = o["thickness"], o.get("offset", 0), o["plane"]
        w = cq.Workplane({"xy": "XY", "xz": "XZ", "yz": "YZ"}[pl]).polyline([(float(a), float(b)) for a, b in o["polygon"]]).close().extrude(t)
        return w.translate({"xy": (0, 0, off - t / 2), "xz": (0, off + t / 2, 0), "yz": (off - t / 2, 0, 0)}[pl])
    raise ValueError(o["op"])

def build(ops, at):
    out = None
    for o in ops:
        w = solid(o)
        if o.get("mode") == "cut":
            if out is not None: out = out.cut(w)
        else:
            out = w if out is None else out.union(w)
    return out.translate(tuple(at))

asm = cq.Assembly(name=DATA["name"])
for p in DATA["parts"]:
    s = build(p["ops"], p["at"])
    asm.add(s, name=p["name"], color=cq.Color(p["color"]))
    print(p["name"], round(s.val().Volume() / 1000, 2), "cm3")
(asm.export if hasattr(asm, "export") else asm.save)(DATA["name"] + ".step")
print("wrote", DATA["name"] + ".step")
`}

/* viewer */
let viewer=null;
async function showCad(el,items,opts){const {J,T}=await loadCad();if(viewer){viewer.stop();viewer=null}
 const w=el.clientWidth||800,h=el.clientHeight||420,R=new T.WebGLRenderer({antialias:true,alpha:true});R.setPixelRatio(Math.min(2,window.devicePixelRatio||1));R.setSize(w,h);R.localClippingEnabled=true;el.innerHTML="";el.appendChild(R.domElement);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,w/h,1,20000);scene.add(new T.HemisphereLight(0xffffff,0x444444,1.4));const dl=new T.DirectionalLight(0xffffff,1.6);dl.position.set(1,2,3);scene.add(dl);
 const clip=new T.Plane(new T.Vector3(0,0,-1),0),group=new T.Group();let box=new T.Box3();
 for(const it of items){const pos=[],nor=[];for(const poly of J.geometries.geom3.toPolygons(it.g)){const v=poly.vertices;for(let k=1;k<v.length-1;k++){const a=v[0],b=v[k],c=v[k+1],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],q=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]],l=Math.hypot(...n)||1;for(const p of [a,b,c]){pos.push(p[0],p[1],p[2]);nor.push(n[0]/l,n[1]/l,n[2]/l)}}}
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute(pos,3));geo.setAttribute("normal",new T.Float32BufferAttribute(nor,3));
  const mat=new T.MeshStandardMaterial({color:it.color||"#b8b8b8",metalness:.35,roughness:.5,side:T.DoubleSide,clippingPlanes:opts&&opts.section?[clip]:[]});const m=new T.Mesh(geo,mat);m.userData={name:it.name,kind:it.kind,color:it.color||"#b8b8b8",source:it.source||""};group.add(m);geo.computeBoundingBox();m.userData.bb=geo.boundingBox.clone();box.union(geo.boundingBox)}
 /* pen or cylinder axis along screen x, tip or base on the left, the part +x side (clip, ports) facing the viewer */group.rotation.set(0,Math.PI/2,Math.PI,"YXZ");scene.add(group);const c=box.getCenter(new T.Vector3()),sz=box.getSize(new T.Vector3()),size=sz.length();group.position.set(-c.z,c.y,-c.x);
 const fit=Math.max(sz.z/(2*Math.tan(17.5*Math.PI/180)*cam.aspect),Math.max(sz.x,sz.y)/(2*Math.tan(17.5*Math.PI/180)))*1.25;let run=true,queued=false;const draw=()=>{if(!run||queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(run)R.render(scene,cam)})};let th=.45,ph=.32,dist=Math.max(fit,size*.6);const place=()=>{cam.position.set(dist*Math.cos(ph)*Math.sin(th),dist*Math.sin(ph),dist*Math.cos(ph)*Math.cos(th));cam.lookAt(0,0,0);draw()};place();
 let drag=null;R.domElement.addEventListener("pointerdown",e=>{drag=[e.clientX,e.clientY];R.domElement.setPointerCapture(e.pointerId)});R.domElement.addEventListener("pointerup",()=>drag=null);
 R.domElement.addEventListener("pointermove",e=>{if(!drag)return;th-=(e.clientX-drag[0])*.008;ph=Math.max(-1.4,Math.min(1.4,ph+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];place()});
 R.domElement.addEventListener("wheel",e=>{e.preventDefault();dist=Math.max(size*.2,Math.min(size*5,dist*(e.deltaY>0?1.1:.9)));place()},{passive:false});
 
 const ro=new ResizeObserver(()=>{const W=el.clientWidth,H=el.clientHeight;if(W&&H){R.setSize(W,H);cam.aspect=W/H;cam.updateProjectionMatrix();draw()}});ro.observe(el);
 /* exploded view: parts spread along the axis in assembly order (by where they sit), side parts lift out sideways */
 const meshes=group.children,order=[...meshes].sort((a,b)=>(a.userData.bb.min.z+a.userData.bb.max.z)-(b.userData.bb.min.z+b.userData.bb.max.z)),span=Math.max(sz.x,sz.y,sz.z),gap=span*.05;
 {let cur=null;order.forEach(m=>{const b=m.userData.bb,cx=(b.min.x+b.max.x)/2,cy=(b.min.y+b.max.y)/2,side=Math.hypot(cx,cy)>Math.max(b.max.x-b.min.x,b.max.y-b.min.y)*.3,len=b.max.z-b.min.z;
  /* fully exploded: every part clear of the one before it along the axis, side parts also lifted off */
  const start=cur===null?b.min.z:cur;m.userData.ex={z:start-b.min.z,x:side?Math.sign(cx||1)*span*.06:0,y:side?Math.sign(cy)*span*.06:0};cur=start+len+gap})}
 const designed="#c9a84c",kept="#9aa0a6",bought="#6f8fb3";
 const apply=o=>{for(const m of meshes){const d=m.userData,e=o.explode||0;m.position.set(d.ex.x*e,d.ex.y*e,d.ex.z*e);m.visible=!(o.hidden&&o.hidden.includes(d.kind));
   m.material.color.set(o.colour==="source"?(/design agent|designed/i.test(d.source)?designed:/bought|supplier|standard/i.test(d.source)?bought:kept):d.color)}
  /* refit the view to what is shown */const vb=new T.Box3();for(const m of meshes)if(m.visible){const bb=m.userData.bb.clone();bb.translate(m.position);vb.union(bb)}
  if(!vb.isEmpty()){const vc=vb.getCenter(new T.Vector3()),vs=vb.getSize(new T.Vector3());group.position.set(-vc.z,vc.y,-vc.x);dist=Math.max(Math.max(vs.z/(2*Math.tan(17.5*Math.PI/180)*cam.aspect),Math.max(vs.x,vs.y)/(2*Math.tan(17.5*Math.PI/180)))*1.25,vs.length()*.6)}place()};
 if(opts)apply(opts);
 viewer={stop:()=>{run=false;ro.disconnect();R.dispose()},apply}}

/* build helpers used by the CAD agent's tools and the CAD page */
async function buildPartCad(kind,features){const {J}=await loadCad();const def=cadPartDef(kind,features||(S.cad[kind]&&S.cad[kind].features)||{});if(!def)throw new Error(`No CAD template for ${kind}.`);const g=partGeom(J,def);if(!g)throw new Error("The part produced no solid.");
 const st=geomStats(J,g,def.density);S.cad[kind]={features:features||(S.cad[kind]&&S.cad[kind].features)||{},def,stats:st,source:def.source,at:Date.now()};return{kind,source:def.source,...st}}
async function buildAssemblyCad(){const {J}=await loadCad();const kinds=cadKinds();const items=[];for(const k of kinds){if(!S.cad[k]||S.cad[k].stale)await buildPartCad(k,S.cad[k]&&S.cad[k].features);const d=S.cad[k].def;items.push({kind:k,name:d.name,g:partGeom(J,d),color:d.color})}
 const clashes=[];for(const [a,b,allow] of CAD_PAIRS){const A_=items.find(i=>i.kind===a),B_=items.find(i=>i.kind===b);if(!A_||!B_)continue;const v=interfere(J,A_.g,B_.g);if(v>(allow||0.5))clashes.push({a:KIND_LABEL[a]||a,b:KIND_LABEL[b]||b,overlap_mm3:v})}
 const mass=items.reduce((s,i)=>s+S.cad[i.kind].stats.mass_g,0),bbs=items.map(i=>J.measurements.measureBoundingBox(i.g)),bb=[[0,0,Math.min(...bbs.map(b=>b[0][2]))],[0,0,Math.max(...bbs.map(b=>b[1][2]))]];
 S.cadAsm={key:specKey("cad"),parts:items.map(i=>i.kind),clashes,mass_g:Math.round(mass),length_mm:Math.round(bb[1][2]-bb[0][2]),at:Date.now()};return S.cadAsm}
async function cadItems(){const {J}=await loadCad();return cadKinds().filter(k=>S.cad[k]).map(k=>({kind:k,name:S.cad[k].def.name,g:partGeom(J,S.cad[k].def),color:S.cad[k].def.color,source:S.cad[k].def.source||S.cad[k].source||""}))}
async function stepFromServer(defs,name){const r=await fetch(apiUrl("api/step"),{method:"POST",headers:serverHeaders({"content-type":"application/json"}),body:JSON.stringify({name,parts:defs.map(d=>({name:d.name,ops:d.ops,at:d.at||[0,0,0],color:d.color}))})});if(!r.ok){let m="";try{m=(await r.json()).error}catch(e){}throw new Error(m||"STEP export failed")}return await r.text()}


/* ---------- assembly half section drawing, from the same CAD ops ---------- */
/* Cut through the plane y = 0. Upper half (+x, the side with clip and ports) hatched as sectioned,
   lower half shown in plain tone. Each part is a mask: added shapes white, cut shapes black. */
function opSection(o){const at=o.at||[0,0,0],R=[];
 if(o.op==="revolve"){const pr=cleanProfile(o.profile);R.push(pr.map(([r,z])=>[z,r]),pr.map(([r,z])=>[z,-r]))}
 else if(o.op==="cyl"){const r=o.d/2;if(o.axis==="x"){if(Math.abs(at[1])<r){const hw=Math.sqrt(r*r-at[1]*at[1]);R.push([[at[2]-hw,at[0]-o.h/2],[at[2]+hw,at[0]-o.h/2],[at[2]+hw,at[0]+o.h/2],[at[2]-hw,at[0]+o.h/2]])}}
  else if(o.axis==="y"){if(Math.abs(at[1])<=o.h/2)R.push([[at[2]-r,at[0]-r],[at[2]+r,at[0]-r],[at[2]+r,at[0]+r],[at[2]-r,at[0]+r]])}
  else if(Math.abs(at[1])<r){const hw=Math.sqrt(r*r-at[1]*at[1]);R.push([[at[2]-o.h/2,at[0]-hw],[at[2]+o.h/2,at[0]-hw],[at[2]+o.h/2,at[0]+hw],[at[2]-o.h/2,at[0]+hw]])}}
 else if(o.op==="box"){const [sx,sy,sz]=o.size;if(Math.abs(at[1])<=sy/2)R.push([[at[2]-sz/2,at[0]-sx/2],[at[2]+sz/2,at[0]-sx/2],[at[2]+sz/2,at[0]+sx/2],[at[2]-sz/2,at[0]+sx/2]])}
 else if(o.op==="extrude"&&o.plane==="xz"){if(Math.abs(o.offset||0)<=o.thickness/2)R.push(o.polygon.map(([a,b])=>[b,a]))}
 return R}
function cadDrawing(title,pnum){const kinds=cadKinds().filter(k=>S.cad[k]&&!(S.cadHidden||[]).includes(k));if(!kinds.length)return"";
 const parts=kinds.map(k=>{const d=S.cad[k].def,at=d.at||[0,0,0];return{k,d,shapes:d.ops.map(o=>({cut:o.mode==="cut",polys:opSection(o).map(p=>p.map(([z,x])=>[z+at[2],x+at[0]]))}))}});
 /* number the parts from the tip or base end, so balloon leaders do not cross */const mid=p=>{const s=p.shapes.find(s=>!s.cut&&s.polys.length);if(!s)return 0;const zs=s.polys[0].map(q=>q[0]);return(Math.min(...zs)+Math.max(...zs))/2};parts.sort((a,b)=>mid(a)-mid(b));
 let z0=1e9,z1=-1e9,x0=1e9,x1=-1e9;for(const p of parts)for(const s of p.shapes)if(!s.cut)for(const pl of s.polys)for(const [z,x] of pl){z0=Math.min(z0,z);z1=Math.max(z1,z);x0=Math.min(x0,x);x1=Math.max(x1,x)}
 if(z0>z1)return"";const W=1180,H=560,dw=W-80,dh=260,k=Math.min(dw/(z1-z0),dh/(x1-x0)),cy=60+dh/2+((x1+x0)/2)*k,X=z=>40+(z-z0)*k,Y=x=>cy-x*k,pt=pl=>pl.map(([z,x])=>`${X(z).toFixed(1)},${Y(x).toFixed(1)}`).join(" ");
 const hatchAng=[45,135,60,120,30,150],r=S.res,row=k=>{const nm=S.cad[k].def.name||k,p=r.parts.find(q=>(q.key===k)||(typeof DFA_KIND==="function"&&DFA_KIND(q.name)===k)||kindOf(q.name)===k);return{name:nm,pn:p?p.pn||"":"",src:S.cad[k].source||S.cad[k].def.source||"",mass:S.cad[k].stats?S.cad[k].stats.mass_g:""}};
 let defs=`<clipPath id="upper"><rect x="0" y="0" width="${W}" height="${cy}"/></clipPath><clipPath id="lower"><rect x="0" y="${cy}" width="${W}" height="${H-cy}"/></clipPath>`,body="",lab="";
 parts.forEach((p,i)=>{const a=hatchAng[i%hatchAng.length],col=p.d.color||"#888";defs+=`<pattern id="h${i}" width="${3.2}" height="${3.2}" patternUnits="userSpaceOnUse" patternTransform="rotate(${a})"><rect width="3.2" height="3.2" fill="#fff"/><line x1="0" y1="0" x2="0" y2="3.2" stroke="#3b3b3b" stroke-width=".55"/></pattern>`;
  defs+=`<mask id="m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#000"/>${p.shapes.map(s=>s.polys.map(pl=>`<polygon points="${pt(pl)}" fill="${s.cut?"#000":"#fff"}"/>`).join("")).join("")}</mask>`;
  const outl=p.shapes.map(s=>s.polys.map(pl=>`<polygon points="${pt(pl)}"/>`).join("")).join("");
  body+=`<g mask="url(#m${i})"><rect clip-path="url(#upper)" width="${W}" height="${H}" fill="url(#h${i})"/><rect clip-path="url(#lower)" width="${W}" height="${H}" fill="${esc(col)}" fill-opacity=".28"/><g fill="none" stroke="#17150f" stroke-width="1.6">${outl}</g></g>`;
  /* balloon: from the top of the part's first added shape */const sh=p.shapes.find(s=>!s.cut&&s.polys.length);if(sh){const pl=sh.polys[0],zs=pl.map(q=>q[0]),zm=(Math.min(...zs)+Math.max(...zs))/2,xm=Math.max(...pl.map(q=>q[1])),bx=40+((i+.5)/parts.length)*dw,by=30;
   lab+=`<path d="M${X(zm).toFixed(1)} ${Y(xm*.7).toFixed(1)}L${bx.toFixed(1)} ${by+11}" stroke="#17150f" stroke-width=".7" fill="none"/><circle cx="${X(zm).toFixed(1)}" cy="${Y(xm*.7).toFixed(1)}" r="1.8" fill="#17150f"/><circle cx="${bx.toFixed(1)}" cy="${by}" r="11" fill="#fff" stroke="#17150f"/><text x="${bx.toFixed(1)}" y="${by+4}" text-anchor="middle" font-size="12">${i+1}</text>`}});
 const L=z1-z0,bomY=60+dh+70,rows=parts.map(p=>row(p.k)),total=rows.reduce((a,x)=>a+(Number(x.mass)||0),0);
 const tbl=`<g font-size="11"><rect x="40" y="${bomY}" width="${W-80-350}" height="${18*(rows.length+1)+6}" fill="none" stroke="#17150f" stroke-width=".8"/><text x="48" y="${bomY+14}" font-weight="600">ITEM</text><text x="90" y="${bomY+14}" font-weight="600">PART</text><text x="300" y="${bomY+14}" font-weight="600">PART NO</text><text x="470" y="${bomY+14}" font-weight="600">SOURCE</text><text x="${W-80-350+30}" y="${bomY+14}" text-anchor="end" font-weight="600">MASS g</text>${rows.map((x,i)=>`<text x="48" y="${bomY+32+i*18}">${i+1}</text><text x="90" y="${bomY+32+i*18}">${esc(String(x.name).slice(0,30))}</text><text x="300" y="${bomY+32+i*18}">${esc(String(x.pn).slice(0,24))}</text><text x="470" y="${bomY+32+i*18}">${esc(String(x.src).replace(/ \(.*\)$/,"").slice(0,32))}</text><text x="${W-80-350+30}" y="${bomY+32+i*18}" text-anchor="end">${x.mass}</text>`).join("")}</g>`;
 const tb=`<g font-size="11"><rect x="${W-380}" y="${bomY}" width="340" height="96" fill="none" stroke="#17150f"/><rect x="${W-380}" y="${bomY}" width="340" height="3" fill="#c9a84c"/><text x="${W-370}" y="${bomY+22}" font-weight="700" font-size="13">AUDECY AI</text><text x="${W-370}" y="${bomY+40}">${esc(String(title).slice(0,52))}</text><text x="${W-370}" y="${bomY+58}">ASSEMBLY HALF SECTION · ${esc(pnum)}</text><text x="${W-370}" y="${bomY+76}">Scale ${(k).toFixed(2)} px/mm · length ${L.toFixed(1)} mm · ${Math.round(total)} g</text><text x="${W-370}" y="${bomY+91}" fill="#6b6658">From the CAD model. Check and sign.</text></g>`;
 const dimY=60+dh+28,dim=`<g stroke="#17150f" stroke-width=".7" font-size="11"><path d="M${X(z0)} ${dimY}H${X(z1)}M${X(z0)} ${dimY-5}v10M${X(z1)} ${dimY-5}v10"/><text x="${(X(z0)+X(z1))/2}" y="${dimY-6}" text-anchor="middle" stroke="none">${L.toFixed(1)}</text></g>`;
 return`<svg class="ga" viewBox="0 0 ${W} ${Math.max(H,bomY+110)}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Assembly half section with ${kinds.length} parts" font-family="Times New Roman, serif"><defs>${defs}</defs><rect width="${W}" height="${Math.max(H,bomY+110)}" fill="#fff"/>${body}<path d="M${X(z0)-14} ${cy}H${X(z1)+14}" stroke="#17150f" stroke-width=".5" stroke-dasharray="14 3 2 3"/>${lab}${dim}${tbl}${tb}<text x="40" y="${60+dh+48}" font-size="11" fill="#6b6658">Upper half sectioned through the axis, lower half in tone.${(S.cadHidden||[]).length?" Hidden parts left out.":""}</text></svg>`}

const CAD_TOOLS={
 cad_parts:{description:"Every part for the CAD model: kind, source (designed by the part design agent, estimated from the specification for carried over parts, or bought), the parameters used, the CAD features you may choose and the ones chosen so far.",inputSchema:{type:"object",properties:{}},
  run:()=>cadKinds().map(k=>{const d=cadPartDef(k,(S.cad[k]&&S.cad[k].features)||{});return{kind:k,name:d.name,source:d.source,params:d.params,features_available:CAD_FEATURES[k]||{},features_chosen:(S.cad[k]&&S.cad[k].features)||{},built:!!S.cad[k]}}),sum:(x,o)=>`${o.length} parts for CAD.`},
 build_cad:{description:"Build the 3D solid of one part with chosen features. Returns volume, mass and bounding box. Features not listed for the part are ignored.",inputSchema:{type:"object",properties:{kind:{type:"string"},features:{type:"object"}},required:["kind"]},
  run:async x=>{const k=String(x.kind);if(!cadKinds().includes(k))throw new Error(`${k} is not a part of this product.`);const f=cleanFeatures(k,x.features||{});return{...await buildPartCad(k,f),features:f}},sum:(x,o)=>`Built ${x.kind}: ${o.mass_g} g, ${o.bbox_mm.join(" x ")} mm.`},
 build_assembly:{description:"Build every part and the assembly, then check the pairs that must not overlap. Returns overlaps (pair and volume), total mass and overall length.",inputSchema:{type:"object",properties:{}},
  run:async()=>await buildAssemblyCad(),sum:(x,o)=>`Assembly: ${o.parts.length} parts, ${o.mass_g} g, ${o.length_mm} mm, ${o.clashes.length} overlap${o.clashes.length===1?"":"s"}.`},
 set_cad_notes:{description:"Record the CAD review: what was modelled, features chosen and why, overlaps found and what must change.",inputSchema:{type:"object",properties:{notes:{type:"string"},issues:{type:"array",items:{type:"string"}}},required:["notes"]},
  run:x=>{S.out.cad={...(S.out.cad||{}),key:specKey("cad"),data:{notes:String(x.notes).slice(0,900),issues:(x.issues||[]).slice(0,8).map(t=>String(t).slice(0,200))}};return"Recorded."},sum:()=>"Recorded the CAD review."}};
Object.assign(PACK_TOOLS,CAD_TOOLS);
function cleanFeatures(k,f){const allowed=CAD_FEATURES[k]||{},out={};for(const [n,v] of Object.entries(f||{})){const spec=allowed[n];if(!spec)continue;if(spec.type==="bool")out[n]=!!v;else if(spec.type==="number"){const x=Number(v);if(isFinite(x))out[n]=Math.min(spec.max,Math.max(spec.min,x))}else if(spec.type==="int"){const x=Math.round(Number(v));if(isFinite(x))out[n]=Math.min(spec.max,Math.max(spec.min,x))}}return out}

/* CAD page */
function cadPage(){const kinds=cadKinds(),built=kinds.filter(k=>S.cad[k]),asm=S.cadAsm,stale=asm&&asm.key!==specKey("cad");
 return head("CAD model",`3D solids of every part and the assembly, built from the part designs and the specification. ${A.mode?"The CAD agent chooses features and checks overlaps.":""}`,nextBtn())+
 `<div class="arow" style="margin-bottom:12px"><button class="btn" id="cadbuild">${asm?"Rebuild":"Build"} the CAD model</button><label class="check"><input type="checkbox" id="cadsection" ${S.cadSection?"checked":""}> Section view</label><label class="check">Exploded <input type="range" id="cadexplode" min="0" max="100" step="1" value="${Math.round((S.cadExplode||0)*100)}" aria-label="Exploded view amount"></label><span class="seg" role="group" aria-label="Colour"><button class="${(S.cadColour||"material")==="material"?"on":""}" data-cadcol="material" aria-pressed="${(S.cadColour||"material")==="material"}">Material</button><button class="${S.cadColour==="source"?"on":""}" data-cadcol="source" aria-pressed="${S.cadColour==="source"}">Designed or reused</button></span>${asm?`<span class="hint">${asm.parts.length} parts · ${inr(asm.mass_g)} g · ${asm.length_mm} mm long${stale?" · out of date, rebuild":""}</span>`:""}</div>`+
 panel("3D model",`<div class="cadview" id="cadview"><p class="hint" style="padding:12px">${built.length?"Loading the 3D model":"Not built yet. Build it here, or run the CAD agent."}</p></div><p class="hint" style="padding:0 12px 8px">Drag to turn, scroll to zoom. Tap a part below to hide it. Exploded spreads the parts in assembly order.${S.cadColour==="source"?" Gold: designed by the part design agent. Blue: bought out. Grey: carried over or estimated.":""}</p><div class="chips" aria-label="Show or hide parts" style="padding:0 12px 12px">${built.map(k=>`<button class="chip" data-cadhide="${esc(k)}" aria-pressed="${!(S.cadHidden||[]).includes(k)}">${esc(S.cad[k].def.name||k)}</button>`).join("")}</div>`,"","flush")+
 (built.length?panel("Assembly half section",`<div id="cadsec">${cadDrawing(drawTitle(),S.released||"Draft")}</div><div class="arow" style="padding:8px 12px"><button class="btn" id="dlsection">Drawing (SVG)</button><span class="hint">Follows the parts shown in the 3D view.</span></div>`,"","fig"):"")+
 (asm?panel("Overlap check",asm.clashes.length?`<ul class="issues">${asm.clashes.map(c=>`<li class="issue block"><b>${esc(c.a)} and ${esc(c.b)}</b><p>Overlap of ${c.overlap_mm3} mm³. A fit or position must change.</p></li>`).join("")}</ul>`:`<p class="hint">No overlaps between parts that must clear each other.</p>`):"")+
 panel("Parts and files",`<div class="tw"><table><thead><tr><th>Part</th><th>Source</th><th class="num">Mass g</th><th class="num">Size mm</th><th>Features</th><th>Files</th></tr></thead><tbody>${kinds.map(k=>{const c=S.cad[k];return`<tr><td>${esc(KIND_LABEL[k]||k)}</td><td>${c?esc(c.source):"Not built"}</td><td class="num">${c?c.stats.mass_g:""}</td><td class="num">${c?c.stats.bbox_mm.join(" x "):""}</td><td>${c?esc(Object.entries(c.features).map(([a,b])=>`${a} ${b}`).join(", ")||"None"):""}</td><td>${c?`<button class="linkbtn" data-cadfile="stl" data-kind="${k}">STL</button> <button class="linkbtn" data-cadfile="dxf" data-kind="${k}">DXF</button> <button class="linkbtn" data-cadfile="py" data-kind="${k}">CadQuery</button>${A.avail.step?` <button class="linkbtn" data-cadfile="step" data-kind="${k}">STEP</button>`:""}`:""}</td></tr>`}).join("")}${built.length?`<tr class="sum"><td>Assembly</td><td></td><td class="num">${asm?inr(asm.mass_g):""}</td><td class="num">${asm?asm.length_mm:""}</td><td></td><td><button class="linkbtn" data-cadfile="stl" data-kind="*">STL</button> <button class="linkbtn" data-cadfile="dxf" data-kind="*">DXF</button> <button class="linkbtn" data-cadfile="py" data-kind="*">CadQuery</button>${A.avail.step?` <button class="linkbtn" data-cadfile="step" data-kind="*">STEP</button>`:""}</td></tr>`:""}</tbody></table></div><p class="hint" id="cadmsg">${A.avail.step?"STEP files are made by CadQuery on your server.":"STEP: run the CadQuery script (pip install cadquery), or start server.mjs on a machine with CadQuery for direct STEP downloads."}</p>`,"","flush")}
const drawTitle=()=>typeof DRAW_TITLE==="function"?DRAW_TITLE():ORCH_DOMAIN;
const repaintSection=()=>{const el=$("#cadsec");if(el)el.innerHTML=cadDrawing(drawTitle(),S.released||"Draft")};
const viewOpts=()=>({section:S.cadSection,explode:S.cadExplode||0,hidden:S.cadHidden||[],colour:S.cadColour||"material"});
async function paintCad(){const el=$("#cadview");if(!el||!cadKinds().some(k=>S.cad[k]))return;try{await showCad(el,await cadItems(),viewOpts())}catch(e){el.innerHTML=`<p class="hint errline" style="padding:12px">${esc(e.message||e)}</p>`}}
async function cadFile(kind,type){const defs=kind==="*"?cadKinds().filter(k=>S.cad[k]).map(k=>S.cad[k].def):[S.cad[kind].def],name=`${S.released||"NPI"}-${kind==="*"?"assembly":kind}`,msg=$("#cadmsg");
 try{let data;if(type==="stl"){const {J}=await loadCad();data=toSTL(J,defs.map(d=>({g:partGeom(J,d)})))}else if(type==="dxf")data=toDXF(defs,name);else if(type==="py")data=toCadQuery(defs,name);else{if(msg)msg.textContent="Making the STEP file with CadQuery";data=await stepFromServer(defs,name)}
  if(S.downloads)await save(`${name}.${type}`,data);if(msg)msg.textContent=`${name}.${type} ready.`}catch(e){if(msg)msg.textContent=String(e.message||e)}}
document.addEventListener("click",e=>{const b=e.target.closest("[data-cadfile]");if(b){cadFile(b.dataset.kind,b.dataset.cadfile);return}if(e.target.id==="cadbuild"){const m=$("#cadmsg");e.target.disabled=true;e.target.textContent="Building";buildAssemblyCad().then(()=>{log("Built the CAD model.");render()}).catch(err=>{e.target.disabled=false;e.target.textContent="Build the CAD model";const v=$("#cadview");if(v)v.innerHTML=`<p class="hint errline" style="padding:12px">${esc(err.message||err)}</p>`})}});
document.addEventListener("change",e=>{if(e.target.id==="cadsection"){S.cadSection=e.target.checked;paintCad()}});
document.addEventListener("input",e=>{if(e.target.id==="cadexplode"){S.cadExplode=Number(e.target.value)/100;if(viewer&&viewer.apply)viewer.apply(viewOpts())}});
document.addEventListener("click",e=>{const h=e.target.closest("[data-cadhide]");if(h){const k=h.dataset.cadhide,l=S.cadHidden||[];S.cadHidden=l.includes(k)?l.filter(x=>x!==k):[...l,k];h.setAttribute("aria-pressed",String(!S.cadHidden.includes(k)));if(viewer&&viewer.apply)viewer.apply(viewOpts());repaintSection();return}
 if(e.target.id==="dlsection"){save(`${S.released||"NPI"}-assembly-section.svg`,cadDrawing(drawTitle(),S.released||"Draft"));return}
 const c=e.target.closest("[data-cadcol]");if(c){S.cadColour=c.dataset.cadcol;for(const b of document.querySelectorAll("[data-cadcol]")){const on=b.dataset.cadcol===S.cadColour;b.classList.toggle("on",on);b.setAttribute("aria-pressed",String(on))}if(viewer&&viewer.apply)viewer.apply(viewOpts())}});
