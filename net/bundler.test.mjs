import { test } from "node:test";
import assert from "node:assert/strict";
import { ethers as E } from "ethers";
import { tag } from "./policy.mjs";
import { replayable } from "./recovery.mjs";
import { rpcOp, selfPaid, walletFunds, operationLogs } from "./bundler.mjs";
import * as X from "./common.mjs";
const sender=E.getAddress("0x"+"ac".repeat(20));
const sample=()=>selfPaid(X.unsigned(sender,"0xdeadbeef"));
test("wallet pays without a paymaster, with bounded gas and factory",()=>{
 const op=sample(), rpc=rpcOp(op);
 assert.equal(rpc.verificationGasLimit,"0x7a120");
 assert.equal(rpc.maxFeePerGas,"0x5f5e100");
 assert.equal(rpc.paymaster,undefined);
 assert.equal(rpc.factory,undefined);
 assert.equal(rpcOp({...op, initCode:sender+"1234"}).factoryData,"0x1234");
 assert.throws(()=>rpcOp({...op,paymasterAndData:"0x01"}));
 assert.throws(()=>rpcOp({...op,gasFees:E.ZeroHash}));
 assert.equal(BigInt(rpc.verificationGasLimit)+BigInt(rpc.callGasLimit)+BigInt(rpc.preVerificationGas),2250000n);
});
test("wallet and EntryPoint funds agree across providers or fail closed",async()=>{
 const node=(n,chain=97,price=10)=>({getBalance:async()=>100n,send:async m=>m==="eth_chainId"?chain:price,call:async()=>E.toBeHex(n,32)});
 assert.deepEqual(await walletFunds([node(23),node(23)],sender),{native:100n,deposit:23n,total:123n});
 for(const b of [node(24),node(23,56),node(23,97,100000001),{...node(23),getBalance:async()=>101n},{...node(23),call:async()=>{throw Error("offline")}}])
   await assert.rejects(walletFunds([node(23),b],sender));
});
test("no automatic resubmission or other chain",()=>{
 const url="https://public.pimlico.io/v2/97/rpc", body=JSON.stringify({method:"eth_sendUserOperation",params:[rpcOp(sample()),X.EP]});
 assert.equal(replayable(tag(url,"POST",body)),false);
 for(const bad of [url+"?x",url.replace("97","56"),url.replace("public","api")])assert.throws(()=>tag(bad,"POST",body));
 assert.throws(()=>tag(url,"POST",body.replace(X.EP,sender)));
});

test("separate operation logs inside a bundle and charge only the matching event",()=>{
 const abi=new E.Interface(X.epABI);
 const event=(id,pm=E.ZeroAddress,cost=10000000000n,success=true)=>({address:X.EP,...abi.encodeEventLog(abi.getEvent("UserOperationEvent"),[id,sender,pm,3,success,cost,100])});
 const j={digest:E.id("ours"),sender,nonce:"3"};
 const before={address:X.EP,topics:[E.id("BeforeExecution()")]};
 const logs=[before,{address:sender},event(E.id("first")),{address:X.T},event(j.digest),{address:sender}];
 assert.deepEqual(operationLogs(logs,j),{logs:[{address:X.T}],fee:"10000000000",gas:"100"});
 for(const invalid of [event(j.digest,sender),event(j.digest,E.ZeroAddress,2n),event(j.digest,E.ZeroAddress,10000000000n,false),event(E.id("other"))])
    assert.throws(()=>operationLogs([before,invalid],j));
 const failed=[before,event(j.digest,E.ZeroAddress,10000000000n,false)];
 const race={...j,kind:"finalize",bundled:true};
 assert.deepEqual(operationLogs(failed,race),{failed:true,logs:[],fee:"10000000000",gas:"100"});
 assert.throws(()=>operationLogs(failed,{...race,ownerOnly:true}));
 assert.throws(()=>operationLogs(failed,{...race,kind:"unshield"}));
 assert.throws(()=>operationLogs([...logs,event(j.digest)],j));
 assert.throws(()=>operationLogs([before,event(j.digest)],{...j,nonce:"4"}));
});
