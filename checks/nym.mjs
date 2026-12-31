// Measures the built gateway (out/bin) with public control requests only: no
// wallet, address or signature. Usage: node checks/nym.mjs [rounds] [output.json]
// The file holds no IP address. The echo step prints only whether they differ.
import {fork} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
const root=path.resolve(import.meta.dirname,".."),bin=path.join(root,"out/bin"),checks=import.meta.dirname;
const rounds=Number(process.argv[2]??3),out=process.argv[3];
// Same limits as the broker: 25 s to open a first tunnel, 22 s for a small read.
// The broker then retries on a new tunnel. Here a stall is counted and not retried.
const LIMIT=22000;
const rpc=(method,params=[])=>JSON.stringify({jsonrpc:"2.0",id:1,method,params});
const post=(url,body)=>({url,method:"POST",body,headers:{"content-type":"application/json"}});
const EV="0x49628fd1471006c1482da88028e9ce4dbb080b815c9b0344d39e5a8e6ec1419f";
export const flows={
  "BSC RPC, BNB Chain":()=>post("https://bsc-testnet.bnbchain.org/",rpc("eth_getBlockByNumber",["finalized",false])),
  "BSC RPC, Sentio":()=>post("https://bsc-testnet.rpc.sentio.xyz/",rpc("eth_getBlockByNumber",["finalized",false])),
  "Zama relayer, key metadata":()=>({url:"https://relayer.testnet.zama.org/v2/keyurl",method:"GET",headers:{}}),
  "Bundler, Pimlico":()=>post("https://public.pimlico.io/v2/97/rpc",rpc("eth_supportedEntryPoints")),
  "History, PublicNode":()=>post("https://bsc-testnet-rpc.publicnode.com/",rpc("eth_getBlockByNumber",["finalized",false])),
  "History, Pinax lookup":()=>post("https://chapel.rpc.pinax.network/",JSON.stringify([{jsonrpc:"2.0",id:1,method:"eth_getLogs",params:[{address:"0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108",topics:[EV,"0x"+"5a".repeat(32)],fromBlock:"0x90a0000",toBlock:"0x90abb00"}]}])),
  "Permit key check, Sepolia":()=>post("https://ethereum-sepolia-rpc.publicnode.com/",rpc("eth_blockNumber")),
};
export function gateway(first=true){
  const sockets=new Map(),wait=new Map();let id=0,ready;
  const child=fork(path.join(bin,"gateway.mjs"),first?["--first-read"]:[],{cwd:bin,windowsHide:true,stdio:["ignore","ignore","ignore","ipc"],
    execArgv:["--permission","--allow-net","--allow-worker","--allow-fs-read="+bin,"--allow-fs-read="+checks,"--import",pathToFileURL(path.join(checks,"sockets.mjs")).href],
    env:{SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,NODE_NO_WARNINGS:"1"}});
  const start=performance.now(),up=new Promise(r=>ready=r);
  child.on("message",m=>{
    if("online" in m)ready({online:m.online,ms:Math.round(performance.now()-start)});
    else if(m.socket)sockets.set(m.socket+":"+m.port,(sockets.get(m.socket+":"+m.port)??0)+1);
    else if(!m.diagnostic){wait.get(m.id)?.(m);wait.delete(m.id)}
    else sockets.set("diagnostic",(sockets.get("diagnostic")??0)+1);
  });
  setTimeout(()=>ready({online:false,timeout:true}),25000).unref();
  child.on("exit",()=>{ready({online:false});for(const f of wait.values())f({failed:true})});
  return {child,up,sockets,stop:()=>child.kill(),send:m=>child.send(m),
    ask:q=>{const t=performance.now(),n=++id;return Promise.race([new Promise(r=>{wait.set(n,r);child.send({...q,id:n})}),new Promise(r=>setTimeout(()=>r({failed:true,timeout:true}),LIMIT).unref())]).then(r=>({...r,ms:Math.round(performance.now()-t)}))}};
}
const mid=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?s[Math.floor(s.length/2)]:null};
if(process.argv[1]===import.meta.filename){
  const setup=[],cold={},warm={},direct={},failed={},hosts=new Map();
  const round=async r=>{
    const g=gateway(),{online,ms}=await g.up;
    if(!online){console.log("round",r+1,"no tunnel within 25 s");failed.setup=(failed.setup??0)+1;g.stop();return}
    setup.push(ms);
    // First contact opens DNS and TLS. The next two reuse the tunnel.
    const bad=[];
    // At most two services at once, like the wallet. The start shifts every
    // round, so no service is always the first through a new tunnel.
    const all=Object.entries(flows),queue=all.map((_,i)=>all[(i+r*2)%all.length]);
    const lane=async()=>{for(let next;(next=queue.shift());){const [name,make]=next;
      for(let i=0;i<3;i++){const a=await g.ask(make());if(a.failed||a.status!==200){failed[name]=(failed[name]??0)+1;bad.push(name+(a.timeout?" stalled":" "+(a.status??"failed")));break}((i?warm:cold)[name]??=[]).push(a.ms)}
    }};
    await Promise.all([lane(),lane()]);
    for(const [h,n] of g.sockets)hosts.set(h,(hosts.get(h)??0)+n);
    g.stop();console.log("round",r+1,"setup",ms,"ms",bad.join(", "));
  };
  // Two tunnels at a time keeps the load low and the run short.
  for(let r=0;r<rounds;r+=2)await Promise.all([r,r+1].filter(x=>x<rounds).map(round));
  for(let r=0;r<rounds*2;r++)for(const [name,make] of Object.entries(flows)){
    const q=make(),t=performance.now();
    try{const a=await fetch(q.url,{method:q.method,body:q.body,headers:q.headers});await a.arrayBuffer();if(a.ok)(direct[name]??=[]).push(Math.round(performance.now()-t))}catch{}
  }
  const service=new Set(Object.values(flows).map(f=>new URL(f().url).hostname));
  const table=Object.keys(flows).map(name=>({flow:name,first:mid(cold[name]??[]),repeat:mid(warm[name]??[]),runs:(cold[name]??[]).length+"+"+(warm[name]??[]).length,direct:mid(direct[name]??[]),failed:failed[name]??0}));
  const result={at:new Date().toISOString(),rounds,setup:{median:mid(setup),all:setup,failed:failed.setup??0},table,
    tcp:[...hosts].map(([host,opened])=>({host,opened})),serviceHostsContactedDirectly:[...hosts.keys()].filter(h=>service.has(h.split(":")[0]))};
  console.table(table);console.log("setup",result.setup,"\ndirect service sockets:",result.serviceHostsContactedDirectly.length,"\nsockets",result.tcp);
  if(out)fs.writeFileSync(out,JSON.stringify(result,null,1));
}
