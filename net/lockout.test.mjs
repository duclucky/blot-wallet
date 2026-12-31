// Regression suite for QW-IA-01..04. Runs the real entry, engine, journal and
// receipt code against mocked providers and a mocked bundler. No sockets.
import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {wallet,Chain,start,tmp,E,X} from "./lockout-chain.mjs";
import {pay,free,to,opts} from "./lockout-cases.mjs";
test("payment recovery",opts,async t=>{await Promise.all([
  t.test("a confirmed payment exposes the signature to the bundler only",async()=>{
    const r=await pay({});free(r);
    assert.equal(r.sent.kind,"bnb");assert.equal(r.c.sent.length,0);assert.equal(r.c.bundled,1);
  }),
  t.test("a recipient that rejects tBNB is refused before signing is released",async()=>{
    const r=await pay({contracts:[to.toLowerCase()],rejects:true,innerSuccess:false});free(r);
    assert.equal(r.sent.failure,"rejected");assert.equal(r.c.bundled,undefined);assert.equal(r.rows.length,0);
  }),
  t.test("an operation that reverts on chain is closed as failed, never as paid",async()=>{
    const r=await pay({contracts:[to.toLowerCase()],innerSuccess:false});free(r);
    assert.equal(r.sent.failure,"reverted");assert.equal(r.rows[0].failed,true);assert.equal(r.rows[0].pending,false);
  }),
  t.test("a bundle submitted through a contract still settles",async()=>{
    const r=await pay({via:"0x"+"99".repeat(20)});free(r);assert.equal(r.sent.kind,"bnb");
  }),
  t.test("one provider cannot choose the nonce",async()=>{
    const r=await pay({lieNonce:8n});free(r);
    assert.equal(r.sent.failure,"conflict");assert.equal(r.c.sent.length,0);assert.equal(r.c.bundled,undefined);
  }),
  t.test("a lost delivery repeats the same operation, at most one execution",async()=>{
    for(const deliver of [false,true]){
      const r=await pay({dropSend:1,deliver});free(r);
      assert.equal(r.sent.kind,"bnb");assert.equal(r.distinct,1);assert.equal(r.c.nonce,6n);
    }
  }),
])});
test("an interrupted first activation can resume",opts,async()=>{
  const c=new Chain(wallet(),{active:false,nonce:0n,dropSend:3}),s=start(c,tmp());
  try{
    assert.equal((await s.run({action:"activate",confirmed:true})).failure,"pending");
    c.dropSend=0;
    assert.equal((await s.run({action:"activate",confirmed:true})).active,true);
    assert.equal(c.nonce,1n);
  }finally{s.stop();}
});
test("private sends refuse wallet and protocol contracts",opts,async()=>{
  const c=new Chain(wallet(),{}),s=start(c,tmp());
  try{
    for(const bad of ["0x58976edAe66B251557E9537F4C915f4afaCbA54c","0x61309e0650427CE2e2085f5C52Bf7BbeaF2AB582",X.T,X.EP,X.ACL])
      assert.equal((await s.run({action:"review",to:bad,amount:"1"})).failure,"recipient");
    assert.equal((await s.run({action:"review",to,amount:"1"})).failure,"empty");
  }finally{s.stop();}
});
test("a private send needs an active wallet, whose balance can be checked",opts,async()=>{
  const c=new Chain(wallet(),{active:false,nonce:0n,handle:E.id("balance")}),s=start(c,tmp());
  try{assert.equal((await s.run({action:"review",to,amount:"1"})).failure,"inactive");assert.equal(c.bundled,undefined);}
  finally{s.stop();}
});
test("a planted plaintext record cannot block payments",opts,async()=>{
  const c=new Chain(wallet(),{}),dir=tmp(),s=start(c,dir);
  try{
    fs.writeFileSync(path.join(dir,"op-"+c.w.address+"-9.json"),JSON.stringify({sender:c.w.address,nonce:"9",to,hash:E.id("x"),bundled:true}));
    const review=await s.run({action:"assetReview",kind:"bnb",to,amount:"0.001"});
    assert.equal(review.failure,undefined,review.failure);
  }finally{s.stop();}
});
import {tag} from "./policy.mjs";
test("the gateway policy has no raw transaction, estimation or address echo route",()=>{
  const rpc="https://bsc-testnet.bnbchain.org/",body=(method,params=[])=>JSON.stringify({jsonrpc:"2.0",id:1,method,params});
  for(const m of ["eth_sendRawTransaction","eth_getLogs"])assert.throws(()=>tag(rpc,"POST",body(m)));
  assert.throws(()=>tag("https://public.pimlico.io/v2/97/rpc","POST",body("eth_estimateUserOperationGas",[{},X.EP])));
  assert.throws(()=>tag("https://api.ipify.org/","GET"));
  assert.equal(tag("https://public.pimlico.io/v2/97/rpc","POST",body("eth_sendUserOperation",[{},X.EP])),"eth_sendUserOperation");
});
import {byDigest,bySender,locate} from "./locate.mjs";
test("operation lookups are bounded and accept one digest or one account",async()=>{
  const pinax="https://chapel.rpc.pinax.network/",other="https://bsc-testnet-rpc.publicnode.com/";
  const ask=(url,topics,to,from=1,address=X.EP)=>tag(url,"POST",JSON.stringify({jsonrpc:"2.0",id:1,method:"eth_getLogs",params:[{address,topics,fromBlock:E.toQuantity(from),toBlock:E.toQuantity(to)}]}));
  const [digest,sender]=[byDigest(E.id("a")),bySender(to)];
  for(const t of [digest,sender]){assert.equal(ask(pinax,t,50000),"eth_getLogs");assert.equal(ask(other,t,8192),"eth_getLogs");}
  for(const bad of [[digest[0]],[digest[0],null],[digest[0],null,null],[digest[0],E.id("a"),sender[2]],[E.id("Transfer()"),E.id("a")],"x"])assert.throws(()=>ask(pinax,bad,100));
  assert.throws(()=>ask(pinax,digest,50001));assert.throws(()=>ask(other,digest,8193));assert.throws(()=>ask(pinax,digest,1,2));
  assert.throws(()=>ask("https://bsc-testnet.bnbchain.org/",digest,100));
  // Every request the lookup builds passes the policy.
  const seen=[],node=(operator,url)=>({operator,batch:async b=>{tag(url,"POST",JSON.stringify(b));seen.push(b.length);return b.map(x=>({id:x.id,result:[]}))},send:async(m,p)=>{tag(url,"POST",JSON.stringify({id:1,jsonrpc:"2.0",method:m,params:p}));return []}});
  const nodes=[node("pinax",pinax),node("publicnode",other),node("bnb","https://bsc-prebsc-dataseed.bnbchain.org/")];
  for(const span of [0,100,4899,5000,640000,20000000])assert.deepEqual(await locate(nodes,150000000+span,150000000,sender),[]);
  assert(seen.every(n=>n<=20)&&seen.reduce((a,b)=>a+b)<200);
});
