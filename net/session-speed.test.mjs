import test from "node:test";
import assert from "node:assert/strict";
import {RoutePool,requestTimeout,bootTimeout} from "./recovery.mjs";
import {RPC} from "./policy.mjs";

const fees={action:"fees",url:"https://"+RPC[1],method:"POST",headers:{},
  body:JSON.stringify([{method:"eth_getBalance"},{method:"eth_call"}])};
test("bounded first attempt only for a small, idempotent fee or connect read",()=>{
  assert.equal(requestTimeout(fees,0),22000);
  assert.equal(requestTimeout(fees,1),85000);
  for(const action of ["withdraw","submit","review","balance","scan"]){
    assert.equal(requestTimeout({...fees,action},0),85000);
  }
  for(const method of ["eth_sendRawTransaction","eth_getLogs"]){
    assert.throws(()=>requestTimeout({...fees,body:JSON.stringify({method})},0),/RPC denied/);
  }
  assert.equal(requestTimeout({...fees,url:"https://public.pimlico.io/v2/97/rpc",
    body:JSON.stringify({method:"eth_supportedEntryPoints",params:[]})},0),85000);
});
test("preparing the tunnel only once reuses it and lock prevents reopening",async()=>{
  let opened=0,closed=0;
  const pool=new RoutePool(()=>{opened++;return {request:async()=>({status:200}),close:()=>closed++}});
  pool.prepare();pool.prepare();
  await pool.run(fees);
  assert.equal(opened,1);
  pool.close();pool.prepare();
  assert.equal(closed,1);
  assert.equal(opened,1);
  await assert.rejects(pool.run(fees));
});

test("only the initial read tunnel has a shorter startup deadline",()=>{
 for(const action of ["connect","fees","review","scan"]){
   assert.equal(bootTimeout(action,1),action==="scan"?18000:25000);
   assert.equal(bootTimeout(action,2),46000);
 }
 for(const action of ["activate","submit","withdraw","balance"])
   assert.equal(bootTimeout(action,1),46000);
});

test("header-only history batches have a short deadline after Nym is ready",()=>{
 const batch=[
   {id:1,jsonrpc:"2.0",method:"eth_chainId",params:[]},
   {id:2,jsonrpc:"2.0",method:"eth_getBlockByNumber",params:["finalized",false]},
   {id:3,jsonrpc:"2.0",method:"eth_getBlockByNumber",params:["0x42",false]}];
 const request={...fees,action:"scan",url:"https://bsc-testnet-rpc.publicnode.com/",body:JSON.stringify(batch)};
 for(const attempt of [0,1]){
   assert.equal(requestTimeout(request,attempt),attempt?18000:12500);
   assert.equal(requestTimeout({...request,action:"submit"},attempt),85000);
   const logs={id:4,jsonrpc:"2.0",method:"eth_getLogs",params:[{
     address:"0xbD875FBC6048461f703691793049Da082CeF9e78",fromBlock:"0x1",toBlock:"0x10",
     topics:["0x67500e8d0ed826d2194f514dd0d8124f35648ab6e3fb5e6ed867134cffe661e9"]}]};
   assert.equal(requestTimeout({...request,body:JSON.stringify([...batch,logs])},attempt),85000);
 }
});
