// Proof links. The account opens one fact about its own private payments to one
// reader address, and nothing else. Rust derives that address, rebuilds these
// calls and refuses any other. The reader's key never enters this process.
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";
import {STATEMENT} from "./statement.mjs";

export const MOST=10;
export const forms=["one","total","least"];
export const acl=new E.Interface(["function allow(bytes32,address)","function allowTransient(bytes32,address)",
  "event Allowed(address indexed caller,address indexed account,bytes32 handle)"]);
export const statement=new E.Interface(["function total(bytes32[],address) returns(bytes32)",
  "function atLeast(bytes32[],uint128,address) returns(bytes32)",
  "event Proof(address indexed owner,address indexed viewer,bytes32 indexed result,uint128 floor,bytes32[] parts)"]);

// Handles rise, so the same payment can never count twice.
export const rising=rows=>[...rows].sort((a,b)=>BigInt(a.handle)<BigInt(b.handle)?-1:1);
export function checkPlan(r){
  const {sender,viewer,form,floor,payments}=r;
  assert(forms.includes(form)&&typeof floor==="string"&&/^(0|[1-9]\d{0,19})$/.test(floor)&&BigInt(floor)<1n<<64n);
  assert((form==="least")===(floor!=="0"));
  assert(E.getAddress(viewer)===viewer&&viewer!==sender&&viewer!==E.ZeroAddress);
  assert(Array.isArray(payments)&&payments.length>0&&payments.length<=(form==="one"?1:MOST));
  let last=0n;
  for(const x of payments){
    assert(E.isHexString(x.handle,32)&&E.isHexString(x.hash,32)&&Number.isSafeInteger(x.index)&&x.index>=0&&x.index<65536);
    assert(BigInt(x.handle)>last);last=BigInt(x.handle);
  }
}
export function proveCalls(r){
  checkPlan(r);
  const parts=r.payments.map(x=>x.handle),lend=(name,h,to)=>[X.ACL,0n,acl.encodeFunctionData(name,[h,to])];
  if(r.form==="one")return [lend("allow",parts[0],r.viewer)];
  return [...parts.map(h=>lend("allowTransient",h,STATEMENT)),[STATEMENT,0n,r.form==="total"?
    statement.encodeFunctionData("total",[parts,r.viewer]):statement.encodeFunctionData("atLeast",[parts,r.floor,r.viewer])]];
}
// The receipt must show this account opening exactly this fact, and moving nothing.
export function checkProof(logs,j){
  checkPlan(j);
  assert(!logs.some(l=>[X.T,X.U].includes(l.address)));
  const parts=j.payments.map(x=>x.handle);
  const opened=logs.filter(l=>l.address===X.ACL&&l.topics[0]===acl.getEvent("Allowed").topicHash).map(l=>acl.parseLog(l).args)
    .filter(e=>e.account===j.viewer);
  assert.equal(opened.length,1);
  const said=logs.filter(l=>l.address===STATEMENT).map(l=>statement.parseLog(l)?.args);
  if(j.form==="one"){
    assert(!said.length&&opened[0].caller===j.sender&&opened[0].handle===parts[0]);
    return {result:parts[0]};
  }
  assert.equal(said.length,1);
  const [e]=said;
  assert(e.owner===j.sender&&e.viewer===j.viewer&&String(e.floor)===j.floor&&[...e.parts].join()===parts.join());
  assert(opened[0].caller===STATEMENT&&opened[0].handle===e.result);
  return {result:e.result};
}
// One direction only. Received and sent amounts never add up to one fact.
export function direction(rows,account){
  assert(rows.every(x=>x.from!==x.to&&x.from!==E.ZeroAddress&&x.to!==E.ZeroAddress));
  const received=rows.filter(x=>x.to===account).length,sent=rows.filter(x=>x.from===account).length;
  if(received===rows.length&&!sent)return "received";
  if(sent===rows.length&&!received)return "sent";
  throw Error("changed");
}
// What the reader will see: an amount, a total, or "1" for yes and "0" for no.
export function fact(form,floor,amounts){
  const sum=amounts.reduce((a,b)=>a+BigInt(b),0n);
  return form==="least"?(sum>=BigInt(floor)?"1":"0"):String(sum);
}
