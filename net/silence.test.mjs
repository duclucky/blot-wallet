// Runs the real broker with a stand-in gateway and engine, without sockets. The
// waiting times are shortened in the copy. Everything else is the shipped code.
import {test} from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import fs from "node:fs";
import path from "node:path";
import {tmp} from "./lockout-chain.mjs";
const gateway=`import fs from "node:fs";
const log=process.env.TEMP+"/opened",n=fs.existsSync(log)?fs.readFileSync(log,"utf8").length:0;fs.appendFileSync(log,"x");
const plan=JSON.parse(fs.readFileSync(process.env.TEMP+"/plan.json","utf8"))[n]??"answers";
process.once("disconnect",()=>process.exit());
process.on("message",q=>{
  fs.appendFileSync(process.env.TEMP+"/seen",n+":"+q.kind+"\\n");
  if(plan==="silent")return;
  setTimeout(()=>process.send({id:q.id,status:plan==="refused"&&q.kind==="eth_chainId"?403:200,headers:{},data:""}),plan==="slow"?900:q.kind==="eth_sendUserOperation"?300:20);
});
process.send({online:true});`;
const engine=`import {createInterface} from "node:readline";
createInterface({input:process.stdin}).on("line",l=>{const t=JSON.parse(l);let left=t.requests.length;const failed=[];
  process.on("message",r=>{if(r.status!==200)failed.push(r.id);if(!--left)process.stdout.write(JSON.stringify({answer:{failed}})+"\\n")});
  t.requests.forEach((m,i)=>process.send({id:i+1,kind:m,url:m==="eth_sendUserOperation"?"https://public.pimlico.io/v2/97/rpc":"https://bsc-testnet.bnbchain.org/",method:"POST",headers:{},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method:m,params:m==="eth_sendUserOperation"?[{},"0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108"]:[]})}));});`;
async function run(plan,requests){
  const dir=tmp(),here=import.meta.dirname;
  for(const f of ["host","recovery","policy","dns","owner-deployment"])fs.copyFileSync(path.join(here,f+".mjs"),path.join(dir,f+".mjs"));
  const limits=path.join(dir,"recovery.mjs"),text=fs.readFileSync(limits,"utf8");
  assert(text.includes("[13000,25000]"));fs.writeFileSync(limits,text.replace("[13000,25000]","[400,600]"));
  fs.writeFileSync(path.join(dir,"gateway.mjs"),gateway);fs.writeFileSync(path.join(dir,"engine.mjs"),engine);
  fs.writeFileSync(path.join(dir,"plan.json"),JSON.stringify(plan));
  // The stand-in gateway writes what it saw, which the real one may not do.
  const host=path.join(dir,"host.mjs");fs.writeFileSync(host,fs.readFileSync(host,"utf8").replace('"--allow-net",','"--allow-net","--allow-fs-write=*","--allow-fs-read=*",'));
  const child=spawn(process.execPath,["--permission","--allow-child-process","--allow-fs-read=*",host,dir],{cwd:dir,stdio:["pipe","pipe","ignore"],
    env:{SystemRoot:process.env.SystemRoot,PATH:process.env.PATH,TEMP:dir,TMP:dir,NODE_NO_WARNINGS:"1"}});
  try{
    const reply=new Promise(r=>createInterface({input:child.stdout}).on("line",l=>r(JSON.parse(l))));
    child.stdin.write(JSON.stringify({action:"balance",requests})+"\n");
    const r=await reply,seen=fs.readFileSync(path.join(dir,"seen"),"utf8").trim().split("\n");
    return {failed:r.answer.failed,seen,replaced:r.timing.filter(e=>e.step==="tunnel-silent").length};
  }finally{child.stdin.end();child.kill();}
}
const opts={timeout:30000,concurrency:4};
test("the broker leaves a tunnel that never answers and repeats only the reads",opts,async t=>{await Promise.all([
  t.test("one silent tunnel",async()=>{
    const r=await run(["silent","answers"],["eth_chainId","eth_call"]);
    assert.deepEqual(r.failed,[]);assert.equal(r.replaced,1);
    assert.deepEqual(r.seen.slice(0,2).sort(),["0:eth_call","0:eth_chainId"]);assert.deepEqual(r.seen.slice(2).sort(),["1:eth_call","1:eth_chainId"]);
  }),
  t.test("two silent tunnels, then a slow one that is given its time",async()=>{
    const r=await run(["silent","silent","slow"],["eth_chainId"]);
    assert.deepEqual(r.failed,[]);assert.equal(r.replaced,2);assert.deepEqual(r.seen,["0:eth_chainId","1:eth_chainId","2:eth_chainId"]);
  }),
  t.test("a tunnel carrying a submission is never closed by this rule, and it is sent once",async()=>{
    const r=await run(["slow"],["eth_sendUserOperation","eth_chainId"]);
    assert.deepEqual(r.failed,[]);assert.equal(r.replaced,0);assert.deepEqual(r.seen.sort(),["0:eth_chainId","0:eth_sendUserOperation"]);
  }),
  t.test("an exit that one service turns away is replaced once",async()=>{
    const r=await run(["refused","answers"],["eth_chainId","eth_chainId"]);
    assert.deepEqual(r.failed,[]);assert.deepEqual(r.seen,["0:eth_chainId","0:eth_chainId","1:eth_chainId","1:eth_chainId"]);
    const all=await run(["refused","refused","answers"],["eth_chainId"]);
    assert.deepEqual(all.failed,[1]);assert.equal(all.seen.length,2);
  }),
  t.test("a submission is not cut off for that reason",async()=>{
    const r=await run(["refused"],["eth_sendUserOperation","eth_chainId"]);
    assert.deepEqual(r.seen.sort(),["0:eth_chainId","0:eth_sendUserOperation"]);
  }),
])});
test("a service that turns away every exit costs one new tunnel, not one for each question",async()=>{
  const {RoutePool}=await import("./recovery.mjs");let opened=0,refuse=true;
  const pool=new RoutePool(()=>{opened++;return {silent:false,fixed:0,close(){},request:async q=>({status:refuse&&q.url.includes("publicnode")?403:200})}});
  const ask=(url,method="eth_chainId")=>pool.run({url,method:"POST",headers:{},action:"review",body:JSON.stringify({jsonrpc:"2.0",id:1,method,params:[]})});
  const sepolia="https://ethereum-sepolia-rpc.publicnode.com/",bsc="https://bsc-testnet.bnbchain.org/";
  for(let i=0;i<4;i++)assert.equal((await ask(sepolia)).status,403);
  assert.equal(opened,2);assert.equal((await ask(bsc)).status,200);assert.equal(opened,2);
  refuse=false;assert.equal((await ask(sepolia)).status,200);
  refuse=true;await ask(sepolia);assert.equal(opened,3); // It had answered in between.
});
