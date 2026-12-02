/**
 * Pen NPI Agent v2.1: customer brief reader.
 *
 * Drop in replacement for the brief parser in packages/core (it replaces the old
 * single pass reader that only ran on the "Read brief" button).
 *
 *   npiReadBrief(text)          -> { values, notes }   fields stated in the text
 *   npiCompose(text, manual)    -> { spec, explicit, assumed }
 *       spec      full specification: defaults, then what the brief states,
 *                 then fields inferred from it, then the engineer's hand edits
 *       explicit  fields the brief states
 *       assumed   field -> reason, for every value the reader inferred
 *
 * Refill and mechanism tables below are copied from the engine (wi and At in the
 * published bundle). In the monorepo, import them from packages/core instead.
 */
const NPI_REFILLS={D1:{len:67,maxWrite:{ball:1e3,hybrid:800,gel:400}},G2:{len:98.1,maxWrite:{ball:4500,hybrid:3e3,gel:1200}},A2:{len:106.8,maxWrite:{ball:2500}},C1:{len:117.4,maxWrite:{ball:2500,gel:900}},RB:{len:110,maxWrite:{gel:1500,roller:1200}},PR:{len:90,maxWrite:{ball:3e3}},"INT-S":{len:38,maxWrite:{fountain:1400}},"INT-L":{len:73,maxWrite:{fountain:2800}}};
const NPI_MECHS={click:{stack:14},twist:{stack:10},capped:{stack:4},magnetic:{stack:4},multi:{stack:40},capless:{stack:22}};

const NPI_DEFAULTS={customer:"OPEN",mech:"click",system:"ball",refill:"G2",tip:"0.7",color:"Blue",mat:"alu",finish:"anodise",barrelLen:104,od:0,write:1200,click:10000,drop:1.5,tempMax:50,tempMin:0,clip:!0,brand:"none",brandLen:40,grip:"none",child:!1,upsideDown:!1,market:"IN",vol:5e4,cost:0};
const NPI_FINISHES={abs:["moulded","chrome","lacquer"],pc:["moulded","lacquer"],rpet:["moulded"],alu:["anodise","lacquer","brushed","bead"],bra:["lacquer","chrome","pvd"],sst:["brushed","bead","pvd"],tit:["anodise","brushed","bead","pvd"]};
const NPI_TIPS={ball:["0.5","0.7","1.0","1.4"],hybrid:["0.5","0.7","1.0"],gel:["0.38","0.5","0.7","1.0"],roller:["0.5","0.7"],fountain:["EF","F","M","B","STUB"]};
const NPI_CUSTOMERS=["OPEN","CUST-014","CUST-027","CUST-033"];
function npiNormalise(raw){
  let e=" "+String(raw||"").toLowerCase()+" ";
  e=e.replace(/[‒–—−]/g,"-").replace(/[‘’]/g,"'").replace(/°\s*/g," deg ").replace(/₹/g," rs ");
  e=e.replace(/(\d),(?=\d)/g,"$1");                       // 50,000 and 2,50,000
  e=e.replace(/([a-z])-(?=[a-z])/g,"$1 ");                 // upside-down, bead-blasted
  e=e.replace(/(\d)\s*-\s*(?=\d)/g,"$1 to ");               // 20-60 C ranges
  e=e.replace(/\bmillimet(?:re|er)s?\b/g,"mm").replace(/\bcentimet(?:re|er)s?\b/g,"cm").replace(/\bkilomet(?:re|er)s?\b/g,"km").replace(/\bmet(?:re|er)s?\b/g,"m").replace(/\bmtrs?\b/g,"m");
  e=e.replace(/(\d+(?:\.\d+)?)\s*cm\b/g,(m,n)=>`${+(n*10).toFixed(2)} mm`);
  e=e.replace(/(\d+(?:\.\d+)?)\s*km\b/g,(m,n)=>`${Math.round(n*1e3)} m`);
  e=e.replace(/(\d+(?:\.\d+)?)\s*(?:crores?|cr)\b/g,(m,n)=>`${Math.round(n*1e7)}`);
  e=e.replace(/(\d+(?:\.\d+)?)\s*(?:lakhs?|lacs?)\b/g,(m,n)=>`${Math.round(n*1e5)}`);
  e=e.replace(/(\d+(?:\.\d+)?)\s*(?:millions?|mn)\b/g,(m,n)=>`${Math.round(n*1e6)}`);
  e=e.replace(/(\d+(?:\.\d+)?)\s*(?:k|thousand)\b/g,(m,n)=>`${Math.round(n*1e3)}`);
  e=e.replace(/\bdeg(?:rees?)?\s*(?:c|celsius|centigrade)\b/g," c ").replace(/\b(?:degrees?|celsius)\b/g," c ").replace(/\s+deg\s+/g," c ");
  e=e.replace(/(\d)\s*c\b/g,"$1 c");
  e=e.replace(/\bminus\s+(?=\d)/g,"-").replace(/\bsub zero\b/g,"below 0 c");
  e=e.replace(/\s+/g," ");
  return e;
}
function npiReadBrief(raw){
  const e=npiNormalise(raw),x={},why={},has=re=>re.test(e),num=re=>{const m=e.match(re);return m?Number(m[1]):void 0};
  const set=(k,v,label)=>{if(v!==void 0&&v!==null&&!(typeof v==="number"&&isNaN(v))){x[k]=v;if(label)why[k]=label}};
  // customer
  const cu=e.match(/\bcust(?:omer)?\s*-?\s*(?:no\.?|id|code)?\s*-?\s*0*(\d{1,3})\b/);
  if(cu){const id="CUST-"+cu[1].padStart(3,"0");if(NPI_CUSTOMERS.includes(id))set("customer",id)}
  if(has(/\b(?:open|any|no) customer\b|\bcatalogue\b|\bcatalog\b/))set("customer","OPEN");
  // mechanism
  if(has(/retractable nib|capless|retractable fountain/))set("mech","capless");
  else if(has(/multi ?pen|multi ?colou?r|multicolou?r|(?:four|4|3|three) colou?r|multiple refills/))set("mech","multi");
  else if(has(/magnetic cap|magnet\b|magnets\b/))set("mech","magnetic");
  else if(has(/\btwist|\brotary\b|\brotating\b|\bswivel/))set("mech","twist");
  else if(has(/\bclick|\bretractable|push button|\bpush mechanism|\bclicker|\bplunger/))set("mech","click");
  else if(has(/screw cap|push cap|snap cap|\bcapped\b|with (?:a )?cap\b|\bcap\b/))set("mech","capped");
  // ink system
  if(has(/fountain|\bnib\b/)&&!has(/ballpoint nib/))set("system","fountain");
  else if(has(/roller ?ball|liquid ink|\broller\b/))set("system","roller");
  else if(has(/\bgel\b/))set("system","gel");
  else if(has(/hybrid|low viscosity/))set("system","hybrid");
  else if(has(/ball ?point|\bball pen|oil based|\bbiro\b/))set("system","ball");
  // refill
  if(has(/\bg2\b|parker|iso 12757/))set("refill","G2");
  else if(has(/\bd1\b|mini refill/))set("refill","D1");
  else if(has(/cross style|cross type|\bc1\b/))set("refill","C1");
  else if(has(/\ba2\b|slim refill|metal refill/))set("refill","A2");
  else if(has(/\brb\b|rollerball refill/))set("refill","RB");
  else if(has(/pressuri[sz]ed|gas refill|space pen|pressure refill/))set("refill","PR");
  else if(has(/long (?:international )?cartridge|international long/))set("refill","INT-L");
  else if(has(/short (?:international )?cartridge|international short|\bcartridge/))set("refill","INT-S");
  // tip
  const tp=e.match(/(?<![\d.])(0\.38|0\.5|0\.7|1\.0|1\.4|1)\s*mm\b(?!\s*(?:barrel|long|outer|od|dia|diameter|wall))/);
  if(tp)set("tip",tp[1]==="1"?"1.0":tp[1]);
  else if(has(/extra fine nib|\bef nib/))set("tip","EF");
  else if(has(/fine nib|\bf nib/))set("tip","F");
  else if(has(/medium nib|\bm nib/))set("tip","M");
  else if(has(/broad nib|\bb nib/))set("tip","B");
  else if(has(/\bstub/))set("tip","STUB");
  else if(has(/medium (?:tip|point)/))set("tip","0.7");
  else if(has(/fine (?:tip|point)/))set("tip","0.5");
  else if(has(/(?:bold|broad) (?:tip|point)/))set("tip","1.0");
  // ink colour
  const co=e.match(/\b(blue|black|red|green)\b/);if(co)set("color",co[1][0].toUpperCase()+co[1].slice(1));
  // material
  if(has(/titanium/))set("mat","tit");
  else if(has(/stainless|\bss ?304\b|\bsteel\b/))set("mat","sst");
  else if(has(/\bbrass\b/))set("mat","bra");
  else if(has(/alumin|\balu\b|\b6061\b/))set("mat","alu");
  else if(has(/recycled pet|\brpet\b|recycled plastic/))set("mat","rpet");
  else if(has(/polycarbonate|\bpc\b/))set("mat","pc");
  else if(has(/\babs\b/))set("mat","abs");
  else if(has(/\bplastic\b|\bmoulded body|\bmolded body/))set("mat","abs","plastic read as ABS");
  // finish
  if(has(/anodi[sz]/))set("finish","anodise");
  else if(has(/\bpvd\b/))set("finish","pvd");
  else if(has(/lacquer|painted|enamel/))set("finish","lacquer");
  else if(has(/chrome/))set("finish","chrome");
  else if(has(/brushed|satin/))set("finish","brushed");
  else if(has(/bead blast|blasted|sand ?blast/))set("finish","bead");
  else if(has(/as moulded|as molded|no finish|unfinished/))set("finish","moulded");
  // barrel length
  set("barrelLen",num(/(\d{2,3}(?:\.\d+)?)\s*mm\s*(?:long\s*)?barrel/)??num(/barrel(?:\s*length)?\s*(?:of|is|:|=|at)?\s*(?:about\s*)?(\d{2,3}(?:\.\d+)?)\s*mm/)??num(/(\d{2,3}(?:\.\d+)?)\s*mm\s*(?:long|length|overall)/)??num(/(?:length|long)\s*(?:of|is|:|=)?\s*(\d{2,3}(?:\.\d+)?)\s*mm/));
  // outer diameter
  set("od",num(/(\d{1,2}(?:\.\d+)?)\s*mm\s*(?:outer|outside|od\b|dia\b|diameter)/)??num(/(?:outer diameter|outside diameter|\bod\b|diameter|\bdia\b)\s*(?:of|is|:|=)?\s*(\d{1,2}(?:\.\d+)?)\s*mm/));
  // drop
  const dropRe=[/(\d(?:\.\d+)?)\s*m\s*(?:drop|fall)/,/(?:drop|fall)(?:\s*test)?(?:\s*height)?\s*(?:of|from|:|=|at)?\s*(\d(?:\.\d+)?)\s*m\b(?!m)/];
  set("drop",num(dropRe[0])??num(dropRe[1]));
  // writing length
  set("write",num(/(\d{3,5})\s*m\b(?!m)\s*(?:of\s*)?(?:writing|write|line|ink)/)??num(/(?:writing length|writes|write|writing distance|line length)\s*(?:of|for|at least|minimum|min|:|=)?\s*(?:at least\s*|minimum\s*)?(\d{3,5})\s*m\b(?!m)/)??num(/(\d{3,5})\s*m\b(?!m)(?!\s*(?:drop|fall))/));
  // actuation life
  set("click",num(/(\d{3,7})\s*(?:clicks|click cycles|actuations|cycles|presses|operations)/)??num(/(?:click|actuation|mechanism) life\s*(?:of|:|=)?\s*(\d{3,7})/));
  // temperatures
  const rng=e.match(/(-?\d{1,2})\s*(?:c\s*)?to\s*(-?\d{1,3})\s*c\b/);
  if(rng){set("tempMin",Number(rng[1]));set("tempMax",Number(rng[2]))}
  else{
    const tmax=num(/(?:up to|upto|max(?:imum)?(?: temp(?:erature)?)?(?: of)?|to|at|withstand|survive)\s*(\d{2,3})\s*c\b/)??num(/(\d{2,3})\s*c\s*(?:max|maximum|heat)/);set("tempMax",tmax);
    const tmin=num(/(?:down to|as low as|min(?:imum)?(?: temp(?:erature)?)?(?: of)?|from)\s*(-\d{1,2})\s*c\b/)??num(/(-\d{1,2})\s*c\b/);set("tempMin",tmin);
  }
  // clip
  if(has(/no clip|without (?:a )?clip|clipless/))set("clip",!1);else if(has(/\bclip/))set("clip",!0);
  // branding
  if(has(/no (?:logo|branding|print|engraving)|unbranded|plain/))set("brand","none");
  else if(has(/engrav|laser|etch/))set("brand","laser");
  else if(has(/pad print|printed logo|screen print|\bprinted\b/))set("brand","pad");
  set("brandLen",num(/(\d{1,3})\s*mm\s*(?:\w+\s*){0,2}(?:logo|mark|engraving|print|branding)/)??num(/(?:logo|mark|engraving|branding)\s*(?:of|:|=|length|size)?\s*(\d{1,3})\s*mm/));
  if(x.brandLen!==void 0&&x.brand===void 0)set("brand","laser","a logo size was given, so laser marking is assumed");
  // grip
  if(has(/rubber grip|soft grip|rubberi[sz]ed|\btpe grip|cushion grip/))set("grip","rubber");else if(has(/knurl/))set("grip","knurl");else if(has(/no grip|plain grip/))set("grip","none");
  // flags
  if(has(/\bchild|\bkids?\b|school|toddler|\bunder 14\b/))set("child",!0);
  if(has(/upside down|any angle|zero gravity|\bspace pen|astronaut|overhead writing/))set("upsideDown",!0);
  // market
  if(has(/\beurope|\beu\b|germany|france|italy|spain|\breach\b|\buk\b|united kingdom/))set("market","EU");
  else if(has(/united states|\busa\b|\bus market|america|prop 65|\bcpsia\b/))set("market","US");
  else if(has(/\bindia\b|domestic/))set("market","IN");
  // volume
  let v=num(/(\d{3,9})\s*(?:pcs|pieces|pens|units|nos|numbers)?\s*(?:a|per|\/|every|each)\s*month/)??num(/(\d{3,9})\s*(?:pcs|pieces|pens|units|nos)?\s*(?:monthly|pm\b|p\.m\.)/)??num(/(?:monthly volume|volume|quantity|qty|demand)\s*(?:of|is|:|=|around|about)?\s*(\d{3,9})/);
  if(v===void 0){const y=num(/(\d{3,10})\s*(?:pcs|pieces|pens|units|nos)?\s*(?:a|per|\/|every|each)?\s*(?:year|annum|annually|yearly|pa\b)/);if(y!==void 0)v=Math.round(y/12)}
  set("vol",v);
  // target cost
  set("cost",num(/(?:rs\.?|inr|rupees)\s*(\d{1,6}(?:\.\d+)?)/)??num(/(\d{1,6}(?:\.\d+)?)\s*(?:rs\b|inr\b|rupees|\/-)/)??num(/(?:target (?:cost|price)|unit cost|cost target|price target|budget)\s*(?:of|is|:|=|under|below)?\s*(\d{1,6})/));
  return{values:x,notes:why};
}
/* Fills the fields the brief did not state, from what it did state. Returns the full
   specification, the assumed fields with a reason each, and the defaults used. */
function npiCompose(raw,manual){
  const r=npiReadBrief(raw),ex=r.values,man=manual||{},s={...NPI_DEFAULTS,...ex,...man},assumed={},given=k=>k in ex||k in man;
  const A=(k,v,why)=>{if(!given(k)&&s[k]!==v){s[k]=v;assumed[k]=why}else if(!given(k)&&!(k in assumed)&&why){assumed[k]=why}};
  // ink system from refill or mechanism
  if(!given("system")){
    if(s.refill==="RB")A("system","roller","an RB refill is a rollerball refill");
    else if(s.refill==="INT-L"||s.refill==="INT-S")A("system","fountain","an ink cartridge means a fountain pen");
    else if(s.mech==="capless")A("system","fountain","a retractable nib is a fountain pen");
    else if(s.refill==="PR"||s.upsideDown)A("system","ball","writing upside down needs a pressurised ballpoint");
  }
  // mechanism from ink system or refill
  if(!given("mech")){
    if(s.system==="fountain")A("mech","capped","fountain pens are capped unless a retractable nib is asked for");
    else if(s.refill==="C1")A("mech","twist","a C1 refill screws into a twist pen");
    else if(s.child)A("mech","capped","children's pens are usually capped");
  }
  // refill from everything above
  if(!given("refill")){
    if(s.upsideDown)A("refill","PR","only a pressurised refill writes upside down");
    else if(s.system==="fountain")A("refill","INT-L","the long international cartridge is the standard fountain fill");
    else if(s.system==="roller")A("refill","RB","rollerball ink needs an RB refill");
    else if(s.mech==="multi")A("refill","D1","multi pens take D1 mini refills");
    else if(s.mech==="twist")A("refill","C1","twist pens usually take a C1 refill");
    else A("refill","G2","G2 is the most common refill for this kind of pen");
  }
  // tip that the ink system offers
  if(!given("tip")){A("tip",s.system==="fountain"?"M":s.system==="gel"?"0.5":"0.7",`the default tip for ${({fountain:"a fountain nib",ball:"ballpoint ink",hybrid:"hybrid ink",gel:"gel ink",roller:"rollerball ink"})[s.system]}`)}
  // material from children's product, finish the material can take
  if(!given("mat")&&s.child)A("mat","abs","children's pens are moulded in ABS");
  if(!given("finish")){const f=NPI_FINISHES[s.mat]||[];if(!f.includes(s.finish))A("finish",f[0],`the usual finish for this material`)}
  // actuation life only matters for click type mechanisms
  if(!given("click")&&!["click","multi","capless"].includes(s.mech))A("click",0,"this mechanism has no click life");
  if(!given("drop")&&s.child)A("drop",1,"the drop height used for children's pens");
  if(!given("barrelLen")&&/\b(?:compact|short|mini|pocket size)\b/.test(npiNormalise(raw))&&s.refill!=="G2"&&s.refill!=="C1")A("barrelLen",80,"a compact pen is read as an 80 mm barrel");
  if(NPI_REFILLS[s.refill]&&NPI_MECHS[s.mech]){const need=Math.ceil(NPI_REFILLS[s.refill].len+(s.system==="fountain"?26:0)+2+NPI_MECHS[s.mech].stack-22);if(!given("barrelLen")&&s.barrelLen<need)A("barrelLen",need,"the shortest barrel that holds this refill and mechanism");const cap=(NPI_REFILLS[s.refill].maxWrite||{})[s.system];if(!given("write")&&cap&&s.write>cap)A("write",cap,"the most this refill can write")}
  if(!given("cost"))s.cost=0;
  for(const k of Object.keys(r.notes))if(!(k in man))assumed[k]=r.notes[k];
  return{spec:s,explicit:ex,assumed};
}




