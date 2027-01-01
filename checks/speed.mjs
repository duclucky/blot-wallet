// Times what a person waits for after opening the wallet, through the built core.
// Uses the public demo wallet, whose key is public, in a temporary profile.
// It only reads: a payment is prepared but never confirmed, so none is sent.
// SPEED_CONNECTED=1 opens Nym first, as the setting "Connect Nym on unlock" does.
// Usage: node checks/speed.mjs [app folder] [sessions at the same time] [balance|review|public|status] [output.jsonl]
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {createInterface} from "node:readline";
import {ethers as E} from "ethers";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const app=path.resolve(process.argv[2]??"out/app"),many=Number(process.argv[3]??3),first=process.argv[4]??"balance",out=process.argv[5];
const LIMIT=Number(process.env.SPEED_LIMIT_S??100)*1000;
const phrase=E.Mnemonic.fromEntropy(E.id("Blot public demo wallet 1. BSC Testnet 97. Anyone may use this key.")).phrase;
const requests={balance:{action:"balance",ownerOnly:false},status:{action:"status"},review:{action:"review",to:E.getAddress("0x"+E.id("Blot speed check").slice(26)),amount:"0.01"},
  public:{action:"assetReview",kind:"unshield",to:"",amount:"0.01",automatic:true,ownerOnly:false}};
async function session(n){
  const home=fs.mkdtempSync(path.join(os.tmpdir(),"qw-speed-")),file=path.join(home,"a.qwallet"),password=randomBytes(12).toString("hex");
  const child=spawn(path.join(app,"blot-core.exe"),[],{cwd:app,windowsHide:true,stdio:["pipe","pipe","ignore"],
    env:{SystemRoot:process.env.SystemRoot,TEMP:home,TMP:home,LOCALAPPDATA:home}});
  const wait=[];createInterface({input:child.stdout}).on("line",l=>wait.shift()?.(JSON.parse(l)));
  const gone=new Promise(r=>child.on("exit",r));gone.then(()=>{for(const w of wait.splice(0))w({error:"closed"})});
  const ask=q=>new Promise(r=>{wait.push(r);child.stdin.write(JSON.stringify(q)+"\n")});
  try{
    const address=(await ask({cmd:"phrase_address",phrase})).ok,made=await ask({cmd:"restore_words",file,password,phrase,expected:address});
    if(made.ok?.address!==address)throw Error("demo wallet");
    // The setting "Connect Nym on unlock": the tunnel opens before the request.
    if(process.env.SPEED_CONNECTED){const r=await ask({cmd:"payment",req:{address,action:"connect"}});if(!r.ok?.answer)throw Error("connect");await new Promise(r=>setTimeout(r,8000))}
    const t=Date.now(),cut=new Promise(r=>setTimeout(()=>r({error:"over the limit"}),LIMIT).unref());
    const r=await Promise.race([ask({cmd:"payment",req:{address,...requests[first]}}),cut]),ms=Date.now()-t;
    return {first,n,ms,ok:!!r.ok?.answer,why:r.error??r.ok?.failure,timing:r.ok?.timing??[]};
  }finally{
    // The network processes end with the core. Wait for it before removing the folder.
    child.stdin.end();setTimeout(()=>child.kill(),4000).unref();await gone;
    fs.rmSync(home,{recursive:true,force:true,maxRetries:5,retryDelay:300});
  }
}
const s=ms=>(ms/1000).toFixed(1);
const all=await Promise.all(Array.from({length:many},(_,n)=>new Promise(r=>setTimeout(r,n*700)).then(()=>session(n)).catch(e=>({first,n,ok:false,why:e.message,timing:[]}))));
for(const r of all){
  const base=r.timing[0]?.at??0,line=r.timing.map(e=>e.online!==undefined?`[tunnel ${e.generation} ${e.online?"open":"failed"} ${s(e.ms)}]`:e.request?`${s(e.at-base)} ${e.request.replace(/eth_/g,"").slice(0,34)} ${s(e.ms)}${e.status===200?"":"!"+e.status}`:e.step?`${s(e.at-base)} <${e.step}>`:"").filter(Boolean);
  console.log(`${first} ${r.ok?"ok":"FAILED "+r.why} ${s(r.ms??0)} s\n   ${line.join(" | ")}`);
  if(out)fs.appendFileSync(out,JSON.stringify(r)+"\n");
}
const good=all.filter(r=>r.ok).map(r=>r.ms).sort((a,b)=>a-b);
console.log(`${first}: ${good.length} of ${many} ok, seconds ${good.map(s).join(" ")}`);
process.exit(good.length?0:1);
