// Prepared reads only. Build one discarded eth_call for fixed public getters
// and four persistAllowed(handle, account) queries on the same latest state.
// The sender of STATICCALL is the simulation, so caller-sensitive methods
// (including signature checks) must never be included here.
import assert from "node:assert/strict";
import {Interface, getAddress, keccak256, ZeroHash} from "ethers";
import {ACL, T, EP, tokenABI, walletABI} from "./common.mjs";
import {impl, factory, fa} from "./factory.mjs";
import {checkCodeHashes,codeHashCall} from "./codehash.mjs";

const wallet = new Interface(walletABI), token = new Interface(tokenABI);
const acl = new Interface(["function persistAllowed(bytes32,address) view returns(bool)"]);
const addr = a => getAddress(a).slice(2).toLowerCase();
const hex = n => n.toString(16).padStart(4,"0");
export function plan(account, owner, handles, compact=false) {
  assert.equal(new Set(handles).size,2);
  assert.equal(handles.length,2);
  assert(!handles.includes(ZeroHash));
  const checks = handles.flatMap(h=>[account,T].map(who=>
    acl.encodeFunctionData("persistAllowed",[h,who])));
  const groups = [
    [factory,[fa.encodeFunctionData("implementation"),fa.encodeFunctionData("predict",[owner])]],
    [account,["ownerKeyHash","entryPoint","getNonce"].map(name=>wallet.encodeFunctionData(name))],
    [T,[token.encodeFunctionData("confidentialBalanceOf",[account])]],
    [ACL,checks],
  ];
  // Memory 28..95 contains ABI input. Result words begin at byte 96.
  let code="73"+addr(EP)+"3f60605273"+addr(impl)+"3f608052";
  let out=160;
  const branches=[];
  const previous=[];
  for(const [target,calls] of groups){
    code+="73"+addr(target);
    for(const data of calls){
      const args=[data.slice(2,10),...(data.slice(10).match(/.{64}/g)??[])];
      args.forEach((word,i)=>{
        if(previous[i]===word)return;
        previous[i]=word;
        const compact=word.replace(/^(00)+/,"")||"00";
        code+=(0x5f+compact.length/2).toString(16)+compact+"60"+hex(32*i).slice(-2)+"52";
      });
      const size=hex((data.length-2)/2).slice(-2);
      if(compact){
        // Stack at the shared helper is [size, return PC, target], top first.
        code+="61"+hex(code.length/2+9)+"60"+size+"61";
        branches.push(code.length);
        code+="0000565b";
      }else{
        // DUP5 reuses the target. Require success AND exactly 32 bytes.
        code+="602061"+hex(out)+"60"+size+"601c845afa3d602014161561";
        branches.push(code.length);
        code+="000057";
      }
      out+=32;
    }
    code+="50";
  }
  code+="61"+hex(out-96)+"6060f3";
  const failure=hex(code.length/2);
  if(compact){
    // Inputs stay below byte 96. Each successful STATICCALL appends exactly
    // one word at MSIZE, initially 160 after both EXTCODEHASH results.
    code+="5b60006000fd";
    const helper=hex(code.length/2);
    for(const at of branches)code=code.slice(0,at)+helper+code.slice(at+4);
    code+="5b60205982601c865afa3d602014161561"+failure+"575056";
    return {data:"0x"+code,checks};
  }
  for(const at of branches)code=code.slice(0,at)+failure+code.slice(at+4);
  return {data:"0x"+code+"5b60006000fd",checks};
}

export function unpack(raw, pins, account, owner){
  assert.match(raw,/^0x[0-9a-fA-F]{768}$/);
  const words=raw.slice(2).match(/.{64}/g).map(x=>"0x"+x);
  checkCodeHashes(raw.slice(0,130),pins.epCodeHash,pins.implCodeHash);
  const addressWord = x => "0x"+"0".repeat(24)+addr(x);
  assert.equal(words[2],addressWord(impl));
  assert.equal(words[3],addressWord(account));
  assert.equal(words[4],owner);
  assert.equal(words[5],addressWord(EP));
  const allowed=words.slice(8);
  assert(allowed.every(w=>w==="0x"+"0".repeat(63)+"1"));
  return {nonce:String(BigInt(words[6])),h:words[7],allowed};
}

export function liveSnapshot(t,handles,{p,q,d,checkChains,mark,compact=false}){
  const sender=t.address, owner=keccak256(t.publicKey);
  const {data,checks}=plan(sender,owner,handles,compact);
  const result=p.send("eth_call",[{data},"latest"]).then(raw=>unpack(raw,d,sender,owner));
  const state=Promise.all([result,p.getCode(sender),q.getCode(sender),
    q.send("eth_call",[codeHashCall(EP,impl),"latest"]),
    checkChains()]).then(([snapshot,a,b,hashes])=>{
      checkCodeHashes(hashes,d.epCodeHash,d.implCodeHash);
      assert.equal(a,b);
      assert.equal(a.toLowerCase(),"0x363d3d373d3d3d363d73"+addr(impl)+"5af43d82803e903d91602b57fd5bf3"+owner.slice(2));
      mark("state-ready");
      return {active:true,sender,owner,h:snapshot.h,nonce:snapshot.nonce};
    });
  const client={async request({method,params}){
    const i=checks.indexOf(params[0].data);
    assert(i>=0);
    assert.equal(method,"eth_call");
    assert.deepEqual(params,[{to:ACL,data:checks[i]},"latest"]);
    return (await result).allowed[i];
  }};
  return {client,state};
}
