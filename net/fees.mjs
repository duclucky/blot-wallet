import {price,limit} from "./rules.mjs";

// Budget for execution, pre-verification and the unused call gas penalty.
const referenceGas=960000n;
export function quote(balance,activationGas=0n){
  if(typeof balance!=="bigint"||balance<0n||activationGas<0n||activationGas>200000n)throw Error("gas");
  const estimate=(referenceGas+activationGas)*price;
  return {feeBalance:String(balance),feeEstimate:String(estimate),feeCap:String(limit*price),
    required:String(balance<limit*price ? limit*price-balance : 0n)};
}
