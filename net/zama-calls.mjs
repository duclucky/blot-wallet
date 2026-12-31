import assert from "node:assert/strict";
import {
  approveContract, wrapContract, unwrapContract, finalizeUnwrapContract,
  confidentialTransferContract, unwrapRequesterContract, unwrapAmountContract,
  decodeUnwrapRequested, decodeUnwrapFinalized, decodeWrap, decodeConfidentialTransfer
} from "@zama-fhe/sdk";
import {encodeFunctionData,decodeFunctionResult,zeroAddress} from "viem";

// Let the pinned SDK build the inner calls. Only the native PQ wallet may
// authorize the ERC-4337 envelope, whose calldata Rust reconstructs independently.
function encode(address,name,call){
  assert.equal(call.address,address);
  assert.equal(call.functionName,name);
  return encodeFunctionData(call);
}
export const zamaCalls=Object.freeze({
  approve:(usd,token,n)=>encode(usd,"approve",approveContract(usd,token,BigInt(n))),
  wrap:(token,self,n)=>encode(token,"wrap",wrapContract(token,self,BigInt(n))),
  unwrap:(token,self,h,proof)=>encode(token,"unwrap",unwrapContract(token,self,self,h,proof)),
  finalize:(token,h,n,proof)=>encode(token,"finalizeUnwrap",finalizeUnwrapContract(token,h,BigInt(n),proof)),
  transfer:(token,to,h,proof)=>encode(token,"confidentialTransfer",confidentialTransferContract(token,to,h,proof))
});
const decoders={Wrap:decodeWrap,UnwrapRequested:decodeUnwrapRequested,
  UnwrapFinalized:decodeUnwrapFinalized,ConfidentialTransfer:decodeConfidentialTransfer};
export function tokenEvent(name,log){
  const value=decoders[name](log);
  assert(value&&value.eventName===name,"unverified");
  return value;
}
async function read(provider,token,name,call){
  const data=await provider.call({to:token,data:encode(token,name,call)});
  return decodeFunctionResult({...call,data});
}
export function requester(provider,token,id){
  return read(provider,token,"unwrapRequester",unwrapRequesterContract(token,id));
}
export function unwrapAmount(provider,token,id){
  return read(provider,token,"unwrapAmount",unwrapAmountContract(token,id));
}
// Closed is a signal to look up the original payment. It is never proof of delivery.
export async function requireOpen(providers,token,self,id){
  assert(providers.length===2&&providers[0]!==providers[1]);
  const rows=await Promise.allSettled(providers.map(p=>requester(p,token,id)));
  if(rows.some(r=>r.status!=="fulfilled"))throw Error("network");
  const [a,b]=rows.map(r=>r.value);
  if(a!==b)throw Error("conflict");
  if(a===zeroAddress)throw Error("closedRequest");
  assert.equal(a,self,"changed");
  return a;
}
