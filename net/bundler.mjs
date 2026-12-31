import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";

// A cancellation pays 20 percent more. Bundlers refuse a replacement for the
// same nonce at an unchanged price while the original is still queued.
export const cancelPrice=120000000n;
export const price=100000000n, verification=500000n, overhead=200000n;
export const limit=2250000n, activationLimit=760000n, withdrawLimit=640000n;
const verifyGas=kind=>kind==="withdraw"?320000n:verification;
export const endpoint="https://public.pimlico.io/v2/97/rpc";
export const settlementLimit=2000000n;
export const feeMode=r=>r.ownerOnly===true&&["unshield","finalize"].includes(r.kind)?"settlement":r.withdrawn!==undefined?"withdraw":r.cancels?"cancel":r.activation;
const priceOf=kind=>kind==="cancel"?cancelPrice:price;
const gasBudget=kind=>kind==="settlement"?settlementLimit:kind==="withdraw"?withdrawLimit:kind?activationLimit:limit;
export function checkBudget(funds,meta){
  const withdrawing=meta.withdrawn!==undefined;
  const cap=gasBudget(feeMode(meta))*priceOf(feeMode(meta));
  if(withdrawing && (meta.activation || BigInt(meta.withdrawn)<=0n ||
     funds.deposit!==BigInt(meta.withdrawn)+cap))throw Error("changed");
  if(funds.total<cap)throw Error("sponsor");
}
export function selfPaid(op,activate=false){
  assert.equal(op.paymasterAndData,"0x");
  const check=verifyGas(activate);
  const gas=gasBudget(activate)-check-overhead;
  return {...op,accountGasLimits:E.solidityPacked(["uint128","uint128"],[check,gas]),
    preVerificationGas:String(overhead),gasFees:E.solidityPacked(["uint128","uint128"],[priceOf(activate),priceOf(activate)])};
}
export function rpcOp(op,activate=false){
  const expected=selfPaid(op,activate);
  for(const k of ["preVerificationGas","gasFees","accountGasLimits"])assert.equal(op[k],expected[k]);
  return {sender:op.sender,nonce:E.toQuantity(op.nonce),callData:op.callData,
    ...(op.initCode==="0x"?{}:{factory:E.getAddress(E.dataSlice(op.initCode,0,20)),factoryData:E.dataSlice(op.initCode,20)}),
    verificationGasLimit:E.toQuantity(verifyGas(activate)),callGasLimit:E.toQuantity(E.dataSlice(op.accountGasLimits,16)),
    preVerificationGas:E.toQuantity(overhead),maxFeePerGas:E.toQuantity(priceOf(activate)),maxPriorityFeePerGas:E.toQuantity(priceOf(activate)),signature:op.signature};
}
export async function walletFunds(nodes,address){
  assert.equal(nodes.length,2);
  const abi=new E.Interface(["function balanceOf(address) view returns(uint256)"]);
  const data=abi.encodeFunctionData("balanceOf",[address]);
  const [a,b]=await Promise.all(nodes.map(async v=>{
    const [chain,native,market,raw]=await Promise.all([v.send("eth_chainId",[]),v.getBalance(address),
      v.send("eth_gasPrice",[]),v.call({to:X.EP,data})]);
    if(BigInt(chain)!==97n||BigInt(market)>price)throw Error("gas");
    const [deposit]=abi.decodeFunctionResult("balanceOf",raw);
    return {native,deposit,total:native+deposit};
  }));
  if(a.native!==b.native||a.deposit!==b.deposit)throw Error("conflict");
  return a;
}
export async function rpc(route,method,params){
  const res=await route(endpoint,{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({id:1,jsonrpc:"2.0",method,params})});
  if(!res.ok)throw Error("bundler");
  const obj=await res.json();
  if(obj.error){
    const err=Error("bundler");
    err.code="RPC_"+Math.abs(Number(obj.error.code))+"_"+(String(obj.error.message).match(/AA[0-9]{2}/)?.[0]||"rejected");
    throw err;
  }
  assert(obj.id===1 && obj.jsonrpc==="2.0" && Object.hasOwn(obj,"result"));
  return obj.result;
}
export async function available(route){
  const [id,eps]=await Promise.all(["eth_chainId","eth_supportedEntryPoints"].map(m=>rpc(route,m,[])));
  if(BigInt(id)!==97n || !eps.some(a=>E.getAddress(a)===X.EP))throw Error("bundler");
}
// In a bundle only the logs after the previous operation and through this
// UserOperationEvent belong to this execution. Factory events precede execution.
// allowFailed: the caller records the spent nonce and fee before reporting a failure.
export function operationLogs(logs,j,allowFailed=false){
  const ep=new E.Interface(X.epABI);
  let start=-1,match;
  for(const [i,l] of logs.entries()){
    if(l.address!==X.EP)continue;
    if(l.topics[0]===E.id("BeforeExecution()")){start=i+1;continue;}
    if(l.topics[0]!==ep.getEvent("UserOperationEvent").topicHash)continue;
    const e=ep.parseLog(l).args;
    if(e.userOpHash===j.digest){
      assert(!match && start>=0 && e.sender===j.sender && e.nonce===BigInt(j.nonce) && e.paymaster===E.ZeroAddress);
      const failed=!e.success;
      if(failed && !allowFailed && !(j.kind==="finalize" && !j.ownerOnly && j.bundled===true))throw Error("reverted");
      assert(e.actualGasCost>0n && e.actualGasCost<=priceOf(feeMode(j))*gasBudget(feeMode(j)));
      assert.equal(e.actualGasCost,e.actualGasUsed*priceOf(feeMode(j)));
      match={...(failed?{failed:true}:{}),logs:logs.slice(start,i),fee:String(e.actualGasCost),gas:String(e.actualGasUsed)};
    }
    start=i+1;
  }
  assert(match);
  return match;
}
