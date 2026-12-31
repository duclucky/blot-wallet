// Drives the built core over its own pipe with a throwaway wallet in a temporary
// profile. Prints no address, words or password. "--live" adds read-only network
// checks through Nym. Nothing is signed for sending and no transaction is made.
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {createInterface} from "node:readline";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const app=path.resolve(process.argv[2]??"out/app"),live=process.argv.includes("--live");
const home=fs.mkdtempSync(path.join(os.tmpdir(),"qw-core-"));
let bad=0;const check=(name,ok,extra="")=>{if(!ok)bad++;console.log((ok?"pass":"FAIL")+"  "+name+(extra?"  "+extra:""))};
function open(dir=app){
  const child=spawn(path.join(dir,"blot-core.exe"),[],{cwd:dir,windowsHide:true,stdio:["pipe","pipe","ignore"],
    env:{SystemRoot:process.env.SystemRoot,TEMP:home,TMP:home,LOCALAPPDATA:home}});
  const wait=[];createInterface({input:child.stdout}).on("line",l=>wait.shift()?.(JSON.parse(l)));
  child.on("exit",()=>{for(const w of wait.splice(0))w({error:"closed"})});
  return {ask:q=>new Promise(r=>{wait.push(r);child.stdin.write(JSON.stringify(q)+"\n")}),close:()=>new Promise(r=>{child.on("exit",r);child.stdin.end()})};
}
const pw=randomBytes(12).toString("hex"),next=randomBytes(12).toString("hex"),file=path.join(home,"a.qwallet"),copy=path.join(home,"b.qwallet"),back=path.join(home,"c.qwallet");
try{
  let c=open();
  const made=await c.ask({cmd:"new",file,password:pw});
  check("creates a wallet",/^0x[0-9a-fA-F]{40}$/.test(made.ok?.address??""));
  check("the file holds no plaintext key",fs.readFileSync(file).subarray(0,8).toString()==="QW97ML01"&&!fs.readFileSync(file).includes(made.ok.owner.slice(2)));
  check("never overwrites a wallet file","error" in await c.ask({cmd:"new",file,password:pw}));
  check("own signature check",(await c.ask({cmd:"verify_key"})).ok===3309);
  check("wrong password cannot show the words",(await c.ask({cmd:"recovery_words",currentPassword:next})).error==="Incorrect current password.");
  const words=(await c.ask({cmd:"recovery_words",currentPassword:pw})).ok;
  check("24 recovery words",words?.length===24);
  check("encrypted backup",(await c.ask({cmd:"backup",file:back,password:next,currentPassword:pw})).ok===true);
  await c.close();
  c=open();
  check("wrong password is refused","error" in await c.ask({cmd:"open",file,password:next}));
  check("reopens the same address",(await c.ask({cmd:"open",file,password:pw})).ok?.address===made.ok.address);
  await c.close();c=open();
  check("opens the backup with its own password",(await c.ask({cmd:"open",file:back,password:next})).ok?.address===made.ok.address);
  const phrase=words.join(" ");
  const found=(await c.ask({cmd:"phrase_address",phrase})).ok;
  check("the words recover the same address",found===made.ok.address);
  await c.close();
  const other=path.join(home,"app");fs.cpSync(app,other,{recursive:true});fs.writeFileSync(path.join(other,"bin/version.dll"),"x");
  c=open(other);await c.ask({cmd:"open",file,password:pw});
  const planted=await c.ask({cmd:"payment",req:{address:made.ok.address,action:"connect"}});
  check("refuses to start beside an unlisted library",/Unknown file/.test(planted.error??""),planted.error);
  await c.close();
  if(live){
    c=open();await c.ask({cmd:"open",file,password:pw});
    const run=async(action,req={})=>{const t=Date.now(),r=(await c.ask({cmd:"payment",req:{address:made.ok.address,action,...req}}));return {r:r.ok??r,s:((Date.now()-t)/1000).toFixed(1)+" s"}};
    let x=await run("connect");check("connects through Nym, chain 97 on two providers",x.r.answer?.connected===true,x.s);
    x=await run("fees");check("reads fees and zero balances",x.r.answer?.native==="0",x.s);
    x=await run("status");check("reports a new wallet as inactive",x.r.answer?.active===false,x.s);
    x=await run("balance");check("an inactive wallet cannot ask for a balance",x.r.failure==="inactive",x.s);
    x=await run("assetReview",{kind:"bnb",to:"0x"+"ab".repeat(20),amount:"0.001"});check("an unfunded payment is refused before signing",["sponsor","gasReserve","funds"].includes(x.r.failure),x.s+" "+x.r.failure);
    await c.close();
  }
}finally{fs.rmSync(home,{recursive:true,force:true})}
process.exit(bad?1:0);
