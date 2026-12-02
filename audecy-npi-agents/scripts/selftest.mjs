// Checks the API key, the model and a tool call round trip, the way the agents use them.
//   npm run selftest
import {readFileSync} from "node:fs";
try{for(const l of readFileSync(new URL("../.env",import.meta.url),"utf8").split(/\r?\n/)){const m=l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);if(m&&!l.trim().startsWith("#")&&process.env[m[1]]===undefined)process.env[m[1]]=m[2]}}catch(e){}
const KEY=process.env.ANTHROPIC_API_KEY,MODEL=process.env.ANTHROPIC_MODEL||"claude-sonnet-5-5",BASE=(process.env.ANTHROPIC_BASE_URL||"https://api.anthropic.com").replace(/\/$/,"");
if(!KEY){console.error("FAIL  ANTHROPIC_API_KEY is not set (put it in .env)");process.exit(1)}
const call=async body=>{const r=await fetch(`${BASE}/v1/messages`,{method:"POST",headers:{"content-type":"application/json","x-api-key":KEY,"anthropic-version":"2023-06-01"},body:JSON.stringify({model:MODEL,max_tokens:512,...body})});const j=await r.json();if(!r.ok)throw new Error(`${r.status} ${j.error&&j.error.message}`);return j};
const tools=[{name:"calc_wall",description:"Wall thickness a pen barrel needs for a drop height.",input_schema:{type:"object",properties:{material:{type:"string"},drop_m:{type:"number"}},required:["material","drop_m"]}}];
try{
  const t0=Date.now();const a=await call({messages:[{role:"user",content:"Reply with ok"}]});console.log(`PASS  key and model ${MODEL} (${Date.now()-t0} ms)`);
  const msgs=[{role:"user",content:"An aluminium pen must survive a 1.5 m drop. Use the tool to get the wall, then state it."}];
  const b=await call({tools,messages:msgs});const u=b.content.find(x=>x.type==="tool_use");if(!u)throw new Error("the model did not call the tool");
  console.log(`PASS  tool call: ${u.name}(${JSON.stringify(u.input)})`);
  msgs.push({role:"assistant",content:b.content},{role:"user",content:[{type:"tool_result",tool_use_id:u.id,content:JSON.stringify({wall_mm:0.6})}]});
  const c=await call({tools,messages:msgs});const txt=c.content.filter(x=>x.type==="text").map(x=>x.text).join(" ");
  if(!/0\.6/.test(txt))throw new Error("the model did not use the tool result: "+txt.slice(0,200));
  console.log("PASS  tool result used: "+txt.replace(/\s+/g," ").slice(0,140));
  console.log("\nThe agents will run on this server. Start it with: npm start");
}catch(e){console.error("FAIL  "+e.message);process.exit(1)}
