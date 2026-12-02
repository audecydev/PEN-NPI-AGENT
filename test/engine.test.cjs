// Runs every test case brief through the engine and compares with test/expected.json.
// Also checks a few free typed briefs are read correctly.
const assert=require("node:assert");
const E=require("../packs/hydraulic/engine.js"),S=require("../packs/hydraulic/scenarios.js"),EXP=require("./expected.json");
const A=E.buildArchive();let pass=0,fail=0;
const t=(name,fn)=>{try{fn();pass++}catch(e){fail++;console.log("FAIL",name,"\n ",e.message)}};
t("archive size",()=>assert.strictEqual(A.length,1420));
for(const sc of S)t(`case ${sc.id}`,()=>{const r=E.runAll(E.composeHyd(sc.brief).spec,A),x=EXP[sc.id];
  assert.strictEqual(r.verdict,x.verdict,"verdict");assert.strictEqual(r.search.best?r.search.best.rec.id:null,x.best,"best match");
  assert.deepStrictEqual(r.rules.map(y=>y.code+":"+y.severity),x.rules,"rules")});
const read=b=>E.readHydBrief(b).values;
t("bore x rod x stroke",()=>{const v=read("Cylinder 63x36x400, 200 bar");assert.deepStrictEqual([v.bore,v.rod,v.stroke,v.pressure],[63,36,400,200])});
t("tonnes and lakh",()=>{const v=read("push 5 t, 1.2 lakh a year");assert.strictEqual(v.load,49.1);assert.strictEqual(v.vol,1e4)});
t("ends by side",()=>{const v=read("clevis rod end, cross tube at the base");assert.strictEqual(v.rodEnd,"clevis");assert.strictEqual(v.baseEnd,"crosstube")});
t("GE bearing gives pin",()=>{const v=read("GE 20 ES 2RS spherical bearings both ends");assert.strictEqual(v.pin,20);assert.strictEqual(v.rodEnd,"sph")});
t("temperature range",()=>{const v=read("works from -40 to 60 C");assert.deepStrictEqual([v.tempMin,v.tempMax],[-40,60])});
t("hand edit survives",()=>{const c=E.composeHyd("50 bore, 25 rod",{rod:28});assert.strictEqual(c.spec.rod,28)});
t("P19112 reuse takes drawing limits",()=>{const sc=S.find(x=>x.id==="p19112"),r=E.runAll(E.composeHyd(sc.brief).spec,A);assert.strictEqual(r.g.tol,1.7);assert.strictEqual(r.g.gTorque,200);assert.strictEqual(r.g.od,65)});
console.log(`${pass} passed, ${fail} failed`);process.exit(fail?1:0);
