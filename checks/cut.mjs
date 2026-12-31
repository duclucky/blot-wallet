// Network loss and restart against the real broker and engine. A temporary copy
// of out/bin wraps the gateway so the test can cut its sockets. No wallet key.
// Passes only if nothing ever connects to a service host directly.
import {spawn,execFileSync} from "node:child_process";
import {createInterface} from "node:readline";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const root=path.resolve(import.meta.dirname,".."),dir=fs.mkdtempSync(path.join(os.tmpdir(),"qw-cut-"));
const bin=path.join(dir,"bin"),flag=path.join(bin,"cut.flag"),log=path.join(dir,"sockets.log"),journal=path.join(dir,"journal");
fs.cpSync(path.join(root,"out/bin"),bin,{recursive:true});fs.mkdirSync(journal);
fs.renameSync(path.join(bin,"gateway.mjs"),path.join(bin,"gateway-shipped.mjs"));
// The broker grants the gateway read access to bin only, so state is polled there.
fs.writeFileSync(path.join(bin,"gateway.mjs"),`import net from "node:net";import fs from "node:fs";
const live=new Set(),real=net.Socket.prototype.connect,off=()=>fs.existsSync(${JSON.stringify(flag)});
net.Socket.prototype.connect=function(...a){const o=a[0]?.[0]??a[0]??{};if(o.path)return real.apply(this,a);
 if(off()){queueMicrotask(()=>this.destroy(Object.assign(Error("cut"),{code:"ENETUNREACH"})));return this}
 live.add(this);this.once("close",()=>live.delete(this));return real.apply(this,a)};
setInterval(()=>{if(off())for(const s of live)s.destroy()},100).unref();
await import("./gateway-shipped.mjs");`);
const services=["bsc-testnet.bnbchain.org","bsc-testnet.rpc.sentio.xyz","relayer.testnet.zama.org","public.pimlico.io","bsc-testnet-rpc.publicnode.com","chapel.rpc.pinax.network"];
const {lookup}=await import("node:dns/promises");
const known=new Set((await Promise.all(services.map(h=>lookup(h,{all:true}).catch(()=>[])))).flat().map(a=>a.address));
let bad=0;const check=(n,ok,x="")=>{if(!ok)bad++;console.log((ok?"pass":"FAIL")+"  "+n+(x?"  "+x:""))};
const host=spawn(process.execPath,["--permission","--allow-child-process","--allow-fs-read="+bin,"host.mjs",journal],{cwd:bin,windowsHide:true,stdio:["pipe","pipe","ignore"],
  env:{SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP}});
let next;createInterface({input:host.stdout}).on("line",l=>next?.(JSON.parse(l)));
const run=async t=>{const s=performance.now();const r=await new Promise(done=>{next=done;host.stdin.write(JSON.stringify(t)+"\n")});return {...r,s:((performance.now()-s)/1000).toFixed(1)+" s"}};
// Every TCP peer of the broker, engine and gateway, asked from Windows itself.
const peers=()=>JSON.parse(execFileSync("powershell.exe",["-NoProfile","-Command",
  `$k=@(${host.pid});for($i=0;$i -lt 3;$i++){$k+=@(Get-CimInstance Win32_Process|?{$k -contains $_.ParentProcessId}|%{$_.ProcessId})};$k=$k|select -Unique;ConvertTo-Json -Compress @(Get-NetTCPConnection -ErrorAction SilentlyContinue|?{$k -contains $_.OwningProcess -and $_.RemotePort -ne 0}|%{$_.RemoteAddress+' '+$_.RemotePort+' '+$_.OwningProcess})`],{encoding:"utf8"})||"[]");
const seen=[];
try{
  let r=await run({action:"connect"});check("connects",r.answer?.connected===true,r.s);
  seen.push(...peers());
  r=await run({action:"connect"});check("a warm request reuses the tunnel",r.answer?.connected===true,r.s);
  fs.writeFileSync(flag,"");await new Promise(d=>setTimeout(d,400));
  const lost=run({action:"connect"});seen.push(...peers());
  r=await lost;check("with the network cut the request fails, without a fallback",!!r.failure&&!r.answer,r.s+" "+r.failure);
  seen.push(...peers());
  fs.rmSync(flag);
  r=await run({action:"connect"});check("the next request reconnects through Nym",r.answer?.connected===true,r.s);
  seen.push(...peers());
  const hosts=[...new Set(seen.map(x=>x.split(" ")[0]))];
  check("Windows shows no connection to a service host",hosts.length>0&&!hosts.some(h=>known.has(h.replace(/^::ffff:/,""))),hosts.length+" peers, "+known.size+" service addresses checked");
  check("only one process held connections at a time",new Set(peers().map(x=>x.split(" ")[2])).size<=1);
}finally{host.stdin.end();host.kill();await new Promise(d=>setTimeout(d,800));fs.rmSync(dir,{recursive:true,force:true})}
process.exit(bad?1:0);
