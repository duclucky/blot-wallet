import test from "node:test";
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import {assetOperation,checkReserve,checkAssetLogs,finalizedAmount,findRequest,wrapper,usd,quantity,destination} from "./assets.mjs";
import * as X from "./common.mjs";
import {storage} from "./private-journal.mjs";
import {tag} from "./policy.mjs";
import {cap} from "./rules.mjs";
const me="0x"+"11".repeat(20),other="0x"+"22".repeat(20),h=E.id("test");
const base={chain:97,cap,sender:me,to:me,active:true,nonce:"4",units:"11000",handle:h,proof:"0x0110"};
const calls=r=>E.AbiCoder.defaultAbiCoder().decode([X.batch],
 new E.Interface(X.walletABI).decodeFunctionData("execute",assetOperation({...base,...r},h).callData)[1])[0];
test("native payment carries only the exact value and empty data",()=>{
 const [c]=calls({kind:"bnb",to:other});assert.equal(c.target,other);assert.equal(c.value,11000n);assert.equal(c.callData,"0x");
 assert.equal(quantity("bnb","0.000000000000000001"),"1");
 for(const x of ["0","1e-6","01","-1","0.0000000000000000001"])assert.throws(()=>quantity("bnb",x));
 for(const a of [me,X.T,X.U,X.EP,E.ZeroAddress,E.getAddress(E.toBeHex(113,20))])assert.throws(()=>destination(a,me));
});
test("fee credit cannot be spent as native balance, unshield reserves two fees",()=>{
 const fee=BigInt(cap);
 assert.throws(()=>checkReserve({...base,kind:"bnb"},{native:0n,total:fee*3n,deposit:fee*3n}));
 checkReserve({...base,kind:"bnb"},{native:11000n,total:fee+11000n,deposit:fee});
 assert.throws(()=>checkReserve({...base,kind:"unshield"},{native:fee,total:fee,deposit:0n}));
});
test("shield grants exactly the reviewed amount then wraps to sender",()=>{
 const [a,b]=calls({kind:"shield"});
 assert.equal(a.target,X.U);assert.equal(b.target,X.T);
 assert.equal(a.callData,usd.encodeFunctionData("approve",[X.T,11000n]));
 assert.equal(b.callData,wrapper.encodeFunctionData("wrap",[me,11000n]));
 for(const kind of ["shield","unshield","finalize","other"])assert.throws(()=>calls({kind,to:other}));
 assert.throws(()=>calls({kind:"unshield",active:false,nonce:"0"}));
 assert.equal(calls({kind:"usd",to:other})[0].callData,usd.encodeFunctionData("transfer",[other,11000n]));
});
test("pending requests require an identical self burn handle and payout event",()=>{
 const event=(address,abi,name,args)=>({address,...abi.encodeEventLog(abi.getEvent(name),args)});
 const burn=event(X.T,new E.Interface(X.tokenABI),"ConfidentialTransfer",[me,E.ZeroAddress,h]);
 const request=event(X.T,wrapper,"UnwrapRequested",[me,h,h]);
 const finish=event(X.T,wrapper,"UnwrapFinalized",[me,h,h,11000n]);
 const pay=event(X.U,usd,"Transfer",[X.T,me,11000n]);
 assert.equal(findRequest([burn,request],me),h);
 for(const bad of [[burn],[request],[burn,request,request]])assert.throws(()=>findRequest(bad,me));
 assert.throws(()=>findRequest([burn,request],other));
 assert.equal(finalizedAmount([pay,finish],me,h),"11000");
 for(const logs of [[pay],[finish],[finish,pay,finish]])assert.throws(()=>finalizedAmount(logs,me,h));
 assert.throws(()=>finalizedAmount([finish,pay],other,h));
 assert.throws(()=>finalizedAmount([finish,pay],me,E.id("other")));
 checkAssetLogs([pay,finish],{...base,kind:"finalize"});
 assert.throws(()=>checkAssetLogs([pay,finish],{...base,kind:"finalize",units:"11"}));
});
test("separate encrypted journal names, no direct relayer fallback",()=>{
 const store=storage("12".repeat(32),me);
 const names=["asset-","op-","credit-"].map(k=>store.convert(k+me+"-0"));
 assert.equal(new Set(names).size,3);
 assert(names.every(x=>!x.includes(me)));
 assert.equal(tag("https://relayer.testnet.zama.org/v2/public-decrypt","POST"),"public-decrypt");
 assert.throws(()=>tag("https://relayer.testnet.zama.org/v2/public-decrypt","GET"));
 assert.throws(()=>tag("https://example.org/v2/public-decrypt","POST"));
});
test("manual finalization can only redeem the proven amount to the fixed wrapper",()=>{
 const [c]=calls({kind:"finalize"});
 assert.equal(c.target,X.T);
 assert.equal(c.value,0n);
 assert.equal(c.callData,wrapper.encodeFunctionData("finalizeUnwrap",[h,"11000",base.proof]));
 for(const change of [{active:false,nonce:"0"},{proof:"0x"},{handle:E.ZeroHash},{to:other},{chain:56}]){
  assert.throws(()=>calls({kind:"finalize",...change}));
 }
});
test("archive payout discovery only permits an unfiltered token-wide topic",()=>{
 const url="https://chapel.rpc.pinax.network/";
 const topic=wrapper.getEvent("UnwrapFinalized").topicHash;
 const send=topics=>tag(url,"POST",JSON.stringify({method:"eth_getLogs",params:[{
  address:X.T,topics,fromBlock:"0x1",toBlock:"0x200"
 }]}));
 assert.equal(send([topic]),"eth_getLogs");
 assert.throws(()=>send([topic,null,h]));
 assert.throws(()=>send([h]));
});

import {ownerToken} from "./owner-deployment.mjs";
test("self settlement has separate approvals, receiver and token-specific receipts",()=>{
 const [a,b]=calls({kind:"shield",ownerOnly:true});
 assert.equal(a.callData,usd.encodeFunctionData("approve",[ownerToken,11000n]));
 assert.equal(b.target,ownerToken);
 for(const kind of ["unshield","finalize"]){
  assert.equal(calls({kind,ownerOnly:true,cap:"200000000000000"})[0].target,ownerToken);
  assert.throws(()=>calls({kind,ownerOnly:true,to:other,cap:"200000000000000"}));
  assert.throws(()=>calls({kind,ownerOnly:"true"}));
 }
 assert.throws(()=>destination(ownerToken,me));
 assert.throws(()=>calls({kind:"usd",to:other,ownerOnly:true}));
 const event=(address,abi,name,args)=>({address,...abi.encodeEventLog(abi.getEvent(name),args)});
 const logs=[
  event(ownerToken,wrapper,"UnwrapFinalized",[me,h,h,11000n]),
  event(X.U,usd,"Transfer",[ownerToken,me,11000n])
 ];
 checkAssetLogs(logs,{...base,kind:"finalize",ownerOnly:true});
 assert.throws(()=>checkAssetLogs(logs,{...base,kind:"finalize"}));
 const request=[
  event(ownerToken,new E.Interface(X.tokenABI),"ConfidentialTransfer",[me,E.ZeroAddress,h]),
  event(ownerToken,wrapper,"UnwrapRequested",[me,h,h])
 ];
 assert.equal(findRequest(request,me,h,ownerToken),h);
 assert.throws(()=>findRequest(request,me,h));
});
test("owner wrapper archive requests are token-wide payout windows only",()=>{
 const send=(topics,toBlock="0x200")=>tag("https://chapel.rpc.pinax.network/","POST",JSON.stringify({method:"eth_getLogs",params:[{
  address:ownerToken,topics,fromBlock:"0x1",toBlock
 }]}));
 const topic=wrapper.getEvent("UnwrapFinalized").topicHash;
 assert.equal(send([topic]),"eth_getLogs");
 assert.throws(()=>send([topic,null,h]));
 assert.throws(()=>send([topic],"0x201"));
 assert.throws(()=>send([new E.Interface(X.tokenABI).getEvent("ConfidentialTransfer").topicHash]));
});

test("qUSDCMock withdrawal caps bind both steps without relaxing the public token",()=>{
 const auto={...base,kind:"unshield",ownerOnly:true,cap:"200000000000000"};
 const op=assetOperation(auto,h);
 assert.equal(BigInt(E.dataSlice(op.accountGasLimits,16)),1300000n);
 assert.throws(()=>assetOperation({...auto,cap},h));
 assert.throws(()=>assetOperation({...auto,ownerOnly:false},h));
 assert.throws(()=>checkReserve(auto,{total:399999999999999n}));
 checkReserve(auto,{total:400000000000000n});
});

test("test money is one fixed amount, created and made private for this wallet only",()=>{
 const [m,a,b]=calls({kind:"fund",units:"100000000"});
 assert.equal(m.target,X.U);assert.equal(m.callData,usd.encodeFunctionData("mint",[me,100000000n]));
 assert.equal(a.callData,usd.encodeFunctionData("approve",[X.T,100000000n]));
 assert.equal(b.target,X.T);assert.equal(b.callData,wrapper.encodeFunctionData("wrap",[me,100000000n]));
 for(const bad of [{to:other},{units:"100000001"},{ownerOnly:true}])assert.throws(()=>calls({kind:"fund",units:"100000000",...bad}));
 const event=(address,abi,name,args)=>({address,...abi.encodeEventLog(abi.getEvent(name),args)});
 const made=event(X.U,usd,"Transfer",[E.ZeroAddress,me,100000000n]),paid=event(X.U,usd,"Transfer",[me,X.T,100000000n]);
 const wrapped=event(X.T,wrapper,"Wrap",[me,100000000n,h]);
 const moved=event(X.T,new E.Interface(X.tokenABI),"ConfidentialTransfer",[E.ZeroAddress,me,h]);
 const j={...base,kind:"fund",units:"100000000"};
 checkAssetLogs([made,paid,wrapped,moved],j);
 for(const logs of [[paid,wrapped,moved],[made,wrapped,moved],[made,paid,moved],[made,made,paid,wrapped,moved]])assert.throws(()=>checkAssetLogs(logs,j));
});
