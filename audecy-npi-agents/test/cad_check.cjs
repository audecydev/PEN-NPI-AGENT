// Builds every CAD part of a few cylinders with JSCAD, checks overlaps, and writes the same
// operations to JSON so tools/step.py can rebuild them in CadQuery for a volume comparison.
const fs=require("fs"),path=require("path"),R=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8"),strip=s=>s.replace(/^if\(typeof module.*$/m,"");
const J=require(process.env.JSCAD||"/home/claude/cadtest/node_modules/@jscad/modeling");
const pack=process.argv[2]||"hydraulic";
const src=[strip(R(`packs/${pack}/engine.js`)),fs.existsSync(path.join(__dirname,"..",`packs/${pack}/data.js`))?strip(R(`packs/${pack}/data.js`)):"",strip(R(`packs/${pack}/design.js`)),strip(R(`packs/${pack}/cadparts.js`)),
 R("core/cad.js").split("/* exports */")[0].replace(/^Object\.assign\(S,.*$/m,""),R("core/cad.js").split("/* exports */")[1].split("/* viewer */")[0]].join("\n");
const harness=new Function("S","window","require","module",src+";return {cadKinds,cadPartDef,partGeom,geomStats,interfere,toCadQuery,toDXF,CAD_PAIRS,geometry,H_DEFAULTS,runAll,buildArchive}");
const S={designs:{},dims:{}};const X=harness(S,{jscadModeling:J},require,{});
const cases=JSON.parse(process.argv[3]||"[]");const out=[];let bad=0;
for(const c of cases){S.designs=Object.fromEntries(Object.entries(c.designs||{}).map(([k,p])=>[k,{params:p,pass:true}]));S.spec={...X.H_DEFAULTS,...c,designs:undefined};S.res=X.runAll({...S.spec,dims:{}},[],null);const items=[];
 for(const k of X.cadKinds()){const def=X.cadPartDef(k,c.features&&c.features[k]);const g=X.partGeom(J,def);items.push({k,def,g,st:X.geomStats(J,g,def.density)})}
 const clashes=[];for(const [a,b] of X.CAD_PAIRS){const A=items.find(i=>i.k===a),B=items.find(i=>i.k===b);if(!A||!B)continue;const v=X.interfere(J,A.g,B.g);if(v>0.5)clashes.push(`${a}/${b} ${v} mm3`)}
 if(clashes.length)bad++;console.log(JSON.stringify(c).slice(0,90),"|",items.map(i=>`${i.k} ${i.st.mass_g}g`).join(", "),"| overlaps:",clashes.join("; ")||"none");
 out.push({name:c.label||"case",parts:items.map(i=>({name:i.k,ops:i.def.ops,at:i.def.at,jscad_mm3:Math.round(Math.abs(J.measurements.measureVolume(i.g))*10)/10}))});
 fs.writeFileSync("/tmp/cq_script.py",X.toCadQuery(items.map(i=>i.def),"check"));fs.writeFileSync("/tmp/check.dxf",X.toDXF(items.map(i=>i.def),"check"))}
fs.writeFileSync("/tmp/cad_cases.json",JSON.stringify(out));process.exit(bad?1:0);
