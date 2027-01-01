import {test} from "node:test";
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import {T,tokenABI} from "./common.mjs";
import {scan as scanStrict,checkedEvent as checkStrict,confirmed,parseMoves} from "./inbox.mjs";
import {storage} from "./private-journal.mjs";
import {archiveRPC,historyRPC,tag} from "./policy.mjs";

const alice="0x"+"11".repeat(20),bob="0x"+"22".repeat(20);
const token=new E.Interface(tokenABI);
const hash="0x"+"cc".repeat(32),blockHash="0x"+"bb".repeat(32);
const makeLog=(index=2,to=bob)=>({
  address:T,blockHash,blockNumber:"0x1000",transactionHash:hash,logIndex:E.toQuantity(index),
  ...token.encodeEventLog(token.getEvent("ConfidentialTransfer"),[alice,to,E.ZeroHash]),
});
const label=pair=>pair.map((p,i)=>Object.assign(p,{operator:p.operator??(i?"onfinality":"bnb")}));
const scan=(pair,...args)=>scanStrict(label(pair),...args);
const checkedEvent=(pair,...args)=>checkStrict(label(pair),...args);
function node(logs=[makeLog()],calls=[],anchor=blockHash){
 return {async send(method,params){
   calls.push({method,params});
   switch(method){
    case "eth_chainId":return "0x61";
    case "eth_getBlockByNumber":return {number:params[0]==="finalized"?"0x1000":params[0],hash:anchor};
    case "eth_getLogs":return logs;
    case "eth_getTransactionReceipt":return {transactionHash:hash,blockHash,blockNumber:"0x1000",status:"0x1",logs};
    default:throw Error("Unexpected request");
   }
 }};
}
test("scan requests never include the watched address and are identical across wallets",async()=>{
 const calls=[],other=[];
 const a=await scan([node(undefined,calls),node(undefined,calls)],bob);
 const b=await scan([node(undefined,other),node(undefined,other)],"0x"+"33".repeat(20));
 assert.deepEqual(calls,other);
 assert.equal(calls.filter(x=>x.method==="eth_getLogs").length,2);
 assert.equal(calls.filter(x=>x.method==="eth_getTransactionReceipt").length,0);
 assert(!JSON.stringify(calls).includes(bob));
 assert.equal(a.rows.length,1);assert.equal(b.rows.length,0);
 assert(!("actual" in a.rows[0]));
 assert.equal(a.rows[0].handle,E.ZeroHash);
});
test("a mismatch or reorg cannot advance the checkpoint",async()=>{
 await assert.rejects(scan([node(),node([])],bob));
 await assert.rejects(scan([node(),node()],bob,4096,E.ZeroHash),/reorg/);
 await assert.rejects(scan([node(),node(undefined,[],E.ZeroHash)],bob));
 assert.throws(()=>parseMoves([makeLog(),makeLog()],4096,4096));
 assert.throws(()=>parseMoves([{...makeLog(),removed:true}],4096,4096));
});
test("same bundle multiple logs verify by index, reject another account",async()=>{
 const pair=[node([makeLog(),makeLog(3)]),node([makeLog(),makeLog(3)])];
 const {rows}=await scan(pair,bob);
 assert.equal(rows.length,2);assert.equal(rows[0].index,3);
 assert.deepEqual(await checkedEvent(pair,bob,rows[1]),rows[1]);
 await assert.rejects(checkedEvent(pair,T,rows[0]));
 await assert.rejects(checkedEvent(pair,bob,{...rows[0],index:9}));
});
test("new history origin rejects signatures, spending and recipient topics",()=>{
 const url="https://"+historyRPC[0]+"/";
 for(const method of ["eth_sendRawTransaction","eth_call","personal_sign"])
  assert.throws(()=>tag(url,"POST",JSON.stringify({method,params:[]})));
 assert.throws(()=>tag(url,"POST",JSON.stringify({method:"eth_getLogs",params:[{address:T,topics:["x",null,bob],fromBlock:1,toBlock:2}]})));
});
test("protected operation records bind the file, key and payload",()=>{
 const s=storage("1".repeat(64),alice),name="op-"+alice+"-0",doc={to:bob};
 const stored=s.encode(name,doc);
 assert(!s.convert(name).includes(alice));assert(!JSON.stringify(stored).includes(bob));
 assert.deepEqual(s.decode(name,stored),doc);
 assert.throws(()=>s.decode(name+"-receipt",stored));
 assert.throws(()=>storage("2".repeat(64),alice).decode(name,stored));
 assert.throws(()=>s.decode(name,{...stored,body:stored.body.slice(2)}));
});
test("log restriction must never permit one source to decide completeness",async()=>{
 const calls=[],v=node(undefined,calls),send=v.send;
 v.send=async (method,params)=>{
   if(method==="eth_getLogs")throw Object.assign(Error("restricted"),{code:"H1S200_N32005"});
   return send(method,params);
 };
 await assert.rejects(scan([node(),v],T),/restricted/);
 assert.equal(calls.filter(x=>x.method==="eth_getTransactionReceipt").length,0);
});
test("a single connection or two RPC aliases at the same operator cannot establish history",async()=>{
 const a=Object.assign(node(),{operator:"bnb"});
 const b=Object.assign(node(),{operator:"bnb"});
 await assert.rejects(scan([a,a],bob),/independent/);
 await assert.rejects(scan([a,b],bob),/independent/);
 await assert.rejects(checkedEvent([a,b],bob,parseMoves([makeLog()],4096,4096)[0]),/independent/);
});
test("bounded backfill keeps public topics, validates the saved tip and never scans past genesis",async()=>{
 const calls=[],pair=[node([],calls),node([],calls)];
 const page=await scan(pair,bob,4096,blockHash,4096,4096);
 assert.deepEqual([page.from,page.to],[0,4095]);
 assert.equal(calls.filter(x=>x.method==="eth_getLogs" && x.params[0].topics.length===1).length,2);
 await assert.rejects(scan(pair,bob,4096,E.ZeroHash,4096,4096),/reorg/);
 assert.equal((await scan(pair,bob,4096,blockHash,9,512)).from,0);
 await assert.rejects(scan(pair,bob,4096,blockHash,4096,1000000));
 await assert.rejects(scan(pair,bob,4096,blockHash,0,4096));
});

test("jump to latest also checks the previous anchor",async()=>{
 const pair=[node([]),node([])];
 const page=await scan(pair,bob,1024,blockHash,0,512,true);
 assert.deepEqual([page.from,page.to],[3585,4096]);
 await assert.rejects(scan(pair,bob,1024,E.ZeroHash,0,512,true),/reorg/);
 await assert.rejects(scan(pair,bob,1024,blockHash,512,512,true));
});

test("both complete public event sets must agree, even for other wallets",async()=>{
 const rows=Array.from({length:49},(_,i)=>({...makeLog(i+1,i===35?bob:alice),transactionHash:E.toBeHex(i+1,32)}));
 const result=await scan([node(rows),node([...rows].reverse())],bob);
 assert.equal(result.rows.length,1);
 await assert.rejects(scan([node(rows),node(rows.slice(0,-1))],bob),/conflict/);
 await assert.rejects(scan([node(rows),node([])],T),/conflict/);
});
test("archive policy allows only public token history and rejects account filters and alternate paths",()=>{
 const payload={address:T,topics:[token.getEvent("ConfidentialTransfer").topicHash],fromBlock:"0x10",toBlock:"0x100f"};
 for(const site of [...archiveRPC,"https://"+historyRPC[0]+"/"]){
   const query=(method,params,url=site)=>tag(url,"POST",JSON.stringify({jsonrpc:"2.0",method,id:1,params}));
   assert.equal(query("eth_getLogs",[payload]),"eth_getLogs");
   assert.equal(query("eth_getBlockByNumber",["finalized",false]),"eth_getBlockByNumber");
   assert.equal(query("eth_chainId",[]),"eth_chainId");
   for(const params of [{topics:[...payload.topics,bob]}, {topics:[hash]}, {address:alice}, {toBlock:"0x4000"}, {fromBlock:"0x7000"}])
     assert.throws(()=>query("eth_getLogs",[{...payload,...params}]));
   for(const method of ["eth_sendRawTransaction","eth_getBalance","eth_call"])assert.throws(()=>query(method,[alice]));
   assert.throws(()=>query("eth_chainId",[],site+"?account=test"));
 }
});

test("batched archive orders by id, covers deployment and forbids mixed requests",async()=>{
 const {archivePage}=await import("./inbox.mjs");
 const start=143691546,older=start+12345,cursor=older+60000;
 const calls=[];
 function provider(operator,change=()=>{}){
   return {operator,async batch(body){
     calls.push(body);
     const rows=body.map(({id,method,params})=>({id,jsonrpc:"2.0",result:method==="eth_chainId"?"0x61":
       method==="eth_getLogs"?[]:{number:params[0]==="finalized"?E.toQuantity(cursor+1):params[0],hash:blockHash}}));
     change(rows);
     return rows.reverse();
   }};
 }
 const run=fn=>archivePage([provider("bnb"),provider("onfinality",fn)],bob,cursor,blockHash,older,40000);
 const page=await run();
 assert.deepEqual([page.from,page.to,page.top],[start,older-1,cursor+1]);
 assert.deepEqual(calls[0],calls[1]);
 const req=calls[0], logs=req.filter(c=>c.method==="eth_getLogs");
 assert.deepEqual(logs.map(c=>[Number(c.params[0].fromBlock),Number(c.params[0].toBlock)]),
  [[start,start+4999],[start+5000,start+9999],[start+10000,older-1]]);
 assert(!JSON.stringify(req).includes(bob));
 for(const site of archiveRPC){
   const check=x=>tag(site,"POST",JSON.stringify(x));
   assert.match(check(req),/eth_getLogs/);
   for(const mutation of [[...req,req[1]], [...req,{id:req.length+1,method:"eth_sendRawTransaction",params:[]}],
     [req],req.map(x=>x.method==="eth_getLogs"?{...x,params:[{...x.params[0],topics:[eventHash(),null,bob]}]}:x)]){
     assert.throws(()=>check(mutation));
   }
 }
 for(const change of [r=>r.pop(),r=>r[0].id=r[1].id,r=>r[0].result="0x1",r=>r[1].result.number="0x2",
   r=>r[2].result.hash=E.ZeroHash,r=>r[3].result.hash=E.ZeroHash,r=>r[4].error={code:1},
   r=>r[4].result=[{...makeLog(),blockNumber:E.toQuantity(start)}]]){
   await assert.rejects(run(change));
 }
 function eventHash(){return token.getEvent("ConfidentialTransfer").topicHash}
});

test("dense backfill uses short ranges and still compares both event lists", async()=>{
 const pair=Array.from(["bnb","pinax"],operator=>({operator,async batch(requests){
   return requests.map(({id,params,method})=>({id,jsonrpc:"2.0",result:method==="eth_chainId"?"0x61":
     method==="eth_getBlockByNumber"?{number:params[0]==="finalized"?E.toQuantity(151475694):params[0],hash:blockHash}:
     [{...makeLog(),blockNumber:params[0].fromBlock}]}));
 }}));
 for(const width of [625,1250,2500]){
   const page=await scanStrict(pair,bob,151475693,blockHash,150509054,width,false);
   assert.equal(page.from,150509054-width);
   assert.equal(page.rows.length,1);
   assert.equal(page.rows[0].block,page.from);
 }
});

test("delta fetch checks both anchors before transferring public logs in one more round",async()=>{
 const {delta}=await import("./inbox.mjs");
 const requests=[];
 function rpc(operator,change=()=>{}){
   return {operator,async batch(query){
     requests.push(query);
     const reply=query.map(({id,method,params})=>({id,jsonrpc:"2.0",
       result:method==="eth_chainId"?"0x61":method==="eth_getLogs"?[makeLog()]:
       {number:params[0]==="finalized"?"0x1000":params[0],hash:blockHash}}));
     change(reply);
     return reply.reverse();
   }};
 }
 const run=(account,change,cursor=4000,hash=blockHash)=>delta([rpc("bnb"),rpc("publicnode",change)],account,cursor,hash,5000);
 const page=await run(bob);
 assert.deepEqual([page.from,page.to,page.rows.length],[4001,4096,1]);
 assert.equal(requests.length,4);
 assert.deepEqual(requests[0],requests[1]);assert.deepEqual(requests[2],requests[3]);
 assert(!JSON.stringify(requests).includes(bob));
 const other=await run(T);
 assert.deepEqual(requests.slice(0,4),requests.slice(4));
 assert.equal(other.rows.length,0);
 const same=await run(bob,undefined,4096);
 assert(same.unchanged);assert.equal(requests.length,10);
 await assert.rejects(run(bob,r=>r.pop()));
 await assert.rejects(run(bob,r=>{r[0].id=r[1].id}));
 await assert.rejects(run(bob,r=>{if(r.length===1)r[0].result=[]}),/conflict/);
 await assert.rejects(run(bob,r=>{if(r.length===3)r[2].result.hash=E.ZeroHash}),/conflict/);
 await assert.rejects(run(bob,undefined,4000,E.ZeroHash),/reorg/);
 await assert.rejects(run(bob,undefined,4100));
 await assert.rejects(run(bob,undefined,4000,""));
 await assert.rejects(delta([rpc("bnb"),rpc("bnb")],bob,4000,blockHash,5000));
});

test("large snapshot tail uses bounded filters and independently anchored unequal heads",async()=>{
 const {delta}=await import("./inbox.mjs");
 const queries=[];
 function rpc(operator,top,change=()=>{}){
   return {operator,async batch(query){
     queries.push(query);
     const reply=query.map(({id,method,params})=>({id,jsonrpc:"2.0",
       result:method==="eth_chainId"?"0x61":method==="eth_getLogs"?[]:
       {number:params[0]==="finalized"?E.toQuantity(top):params[0],hash:blockHash}}));
     change(reply,query);
     return reply.reverse();
   }};
 }
 const run=change=>delta([rpc("bnb",20001,change),rpc("pinax",20000)],bob,4000,blockHash,20000);
 const page=await run();
 assert.deepEqual([page.from,page.to,page.top],[4001,20000,20000]);
 assert.deepEqual(queries.map(q=>q.length),[3,3,5,4]);
 for(const [i,query] of queries.entries()){
   tag(archiveRPC[i%2?2:0],"POST",JSON.stringify(query));
   assert(!JSON.stringify(query).includes(bob));
 }
 assert.deepEqual(queries[3].map(q=>[Number(q.params[0].fromBlock),Number(q.params[0].toBlock)]),
    [[4001,9000],[9001,14000],[14001,19000],[19001,20000]]);
 await assert.rejects(run(r=>{if(r.length===5)r[0].result.hash=E.ZeroHash}),/conflict/);
 await assert.rejects(run(r=>{if(r.length===5)r[2].result=[makeLog()]}));
 await assert.rejects(run(r=>{if(r.length===5)r[1].result=[makeLog()]}),/conflict/);
});
test("a payment is checked on the next independent pair, unless a source disagrees",async()=>{
 const row=parseMoves([makeLog()],4096,4096)[0],calls=[],good=(operator,...rest)=>Object.assign(node(...rest),{operator});
 const gone=(operator,code)=>({operator,async send(){throw Object.assign(Error("network"),{code})}});
 const bnb=good("bnb"),backup=good("pinax",[makeLog()],calls),never=()=>({operator:"onfinality",send(){assert.fail("asked too many sources")}});
 for(const code of ["H0S200_4444","H2S429_empty",undefined])
  assert.deepEqual(await confirmed([[bnb,gone("publicnode",code)],[bnb,backup],[bnb,never()]],bob,[row]),[row]);
 assert.equal(calls.length,12);
 await assert.rejects(confirmed([[bnb,good("publicnode",[makeLog(7)])],[bnb,never()]],bob,[row]),{name:"AssertionError"});
 await assert.rejects(confirmed([[bnb,gone("publicnode","a")],[bnb,gone("pinax","b")]],bob,[row]),{code:"b"});
 await assert.rejects(confirmed([[bnb,good("bnb")]],bob,[row]),/independent/);
});
