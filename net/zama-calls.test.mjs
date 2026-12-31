import {test} from "node:test";
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import {zamaCalls,requireOpen,unwrapAmount} from "./zama-calls.mjs";
import {wrapper,usd,findRequest,finalizedAmount} from "./assets.mjs";
import {T,U,tokenABI,payment} from "./common.mjs";
import {ownerToken} from "./owner-deployment.mjs";
const me=E.getAddress("0x"+"ab".repeat(20)),h=E.id("proof"),proof="0x1234";
const abi=new E.Interface(tokenABI);
const log=(address,iface,name,args)=>({address,...iface.encodeEventLog(name,args)});
const node=address=>({call:async({to,data})=>{
  assert.equal(to,T);
  if(data===wrapper.encodeFunctionData("unwrapAmount",[h]))return h;
  assert.equal(data,wrapper.encodeFunctionData("unwrapRequester",[h]));
  return E.zeroPadValue(address,32);
}});
test("SDK inner calls preserve the reviewed ABI and self-only receiver on both wrappers",()=>{
 for(const token of [T,ownerToken]){
  for(const amount of [1n,10000n,(1n<<64n)-1n]){
    assert.equal(zamaCalls.approve(U,token,amount),usd.encodeFunctionData("approve",[token,amount]));
    assert.equal(zamaCalls.wrap(token,me,amount),wrapper.encodeFunctionData("wrap",[me,amount]));
    assert.equal(zamaCalls.finalize(token,h,amount,proof),wrapper.encodeFunctionData("finalizeUnwrap",[h,amount,proof]));
  }
  assert.equal(zamaCalls.unwrap(token,me,h,proof),wrapper.encodeFunctionData("unwrap",[me,me,h,proof]));
 }
 assert.equal(payment(me,[h,proof]),abi.encodeFunctionData("confidentialTransfer",[me,h,proof]));
});
test("only two matching open reads may release a proof request",async()=>{
 const read=(a,b)=>requireOpen([a,b],T,me,h);
 assert.equal(await read(node(me),node(me)),me);
 assert.equal(await unwrapAmount(node(me),T,h),h);
 const same=node(me);
 await assert.rejects(read(same,same));
 await assert.rejects(read(node(me),node(E.ZeroAddress)),/conflict/);
 await assert.rejects(read(node(U),node(U)),/changed/);
 await assert.rejects(read(node(me),{call:async()=>{throw Error();}}),/network/);
 await assert.rejects(read(node(E.ZeroAddress),node(E.ZeroAddress)),/closedRequest/);
});
test("SDK receipt decoders reject a spoofed emitter and a payout without the matched ERC20 transfer",()=>{
 const request=log(T,wrapper,"UnwrapRequested",[me,h,h]);
 const burn=log(T,abi,"ConfidentialTransfer",[me,E.ZeroAddress,h]);
 assert.equal(findRequest([request,burn],me),h);
 assert.throws(()=>findRequest([{...request,address:U},burn],me));
 const finish=log(T,wrapper,"UnwrapFinalized",[me,h,h,10000n]);
 const pay=log(U,usd,"Transfer",[T,me,10000n]);
 assert.equal(finalizedAmount([finish,pay],me,h),"10000");
 assert.throws(()=>finalizedAmount([finish,{...pay,address:me}],me,h));
 assert.throws(()=>finalizedAmount([finish,log(U,usd,"Transfer",[T,me,10001n])],me,h));
});
