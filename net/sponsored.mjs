import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";
import {initCode} from "./factory.mjs";
import {operator,paymaster,runtimeHash} from "./sponsorship.mjs";

export const float=270000000000000n,price=100000000n,limit=4000000n;
export const router=new E.Interface([
 "function sponsor("+X.tuple+" op) payable",
 "event Sponsored(bytes32 indexed digest,uint256 debit,uint256 refund)"
]);
export function sponsored(op,until){
 assert(Number.isSafeInteger(until)&&until>0);
 return {...op,gasFees:E.solidityPacked(["uint128","uint128"],[price,price]),
   paymasterAndData:E.solidityPacked(["address","uint128","uint128","uint48"],[paymaster,100000,0,until])};
}
export function activation(sender,owner,until){
 const op=X.unsigned(sender,new E.Interface(X.walletABI).encodeFunctionData("ownerKeyHash"));
 op.initCode=initCode(owner,false);
 op.accountGasLimits=E.solidityPacked(["uint128","uint128"],[850000,1550000]);
 return sponsored(op,until);
}
export function envelope(op,nonce){
 assert(Number.isSafeInteger(nonce)&&nonce>=0);
 return {type:0,chainId:97,nonce,to:paymaster,gasPrice:price,gasLimit:limit,value:float,data:router.encodeFunctionData("sponsor",[op])};
}
export function verifyRaw(raw,expected){
 const tx=E.Transaction.from(raw);
 assert(tx.isSigned()&&tx.from===operator&&tx.unsignedHash===E.Transaction.from(expected).unsignedHash);
 return tx.hash;
}
export async function checkService(nodes){
 await Promise.all(nodes.map(async v=>assert.equal(E.keccak256(await v.getCode(paymaster)),runtimeHash)));
}
export function auditSponsored(r,j,ep){
 const ops=X.events(r,ep,"UserOperationEvent");
 const events=X.events(r,{target:paymaster,interface:router},"Sponsored");
 assert.equal(ops.length,1);assert.equal(events.length,1);
 const [op]=ops,[settled]=events;
 assert(op.success&&op.paymaster===paymaster&&op.sender===j.sender&&op.nonce===BigInt(j.nonce));
 assert(op.userOpHash===j.digest&&settled.digest===j.digest);
 assert(settled.debit===op.actualGasCost&&settled.debit>0n&&settled.debit+settled.refund===float);
 return String(settled.debit);
}
