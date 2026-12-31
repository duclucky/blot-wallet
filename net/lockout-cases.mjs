// Shared by lockout.test.mjs and cancel.test.mjs.
import assert from "node:assert/strict";
import {wallet,Chain,start,tmp,E} from "./lockout-chain.mjs";
export const to=E.getAddress("0x"+"ab".repeat(20)),other=E.getAddress("0x"+"cd".repeat(20));
export const opts={concurrency:4,timeout:150000};
export async function pay(options,recover){
  const c=new Chain(wallet(),options),dir=tmp(),s=start(c,dir);
  try{
    const review=await s.run({action:"assetReview",kind:"bnb",to,amount:"0.001"});
    assert(!review.failure,review.failure);
    const sent=await s.run({action:"assetSend",confirmed:true,review});
    Object.assign(c,{innerSuccess:true,lieNonce:null,failSim:false,rejects:false,rejectSend:false,dropSend:0});
    const extra=await recover?.(s,c);
    s.stop();
    // A restart must not change the outcome.
    const again=start(c,dir);again.key(s.getKey());
    const next=await again.run({action:"assetReview",kind:"bnb",to:other,amount:"0.001"});
    const rows=(await again.run({action:"assetLog"})).rows;again.stop();
    return {c,sent,extra,next,rows,distinct:new Set(c.digests??[]).size};
  }finally{s.stop();}
}
export const free=r=>assert.equal(r.next.failure,undefined,"wallet stays locked: "+r.next.failure);
