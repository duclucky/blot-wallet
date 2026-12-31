import assert from "node:assert/strict";
export function* payoutWindows(block,tip){
 const first=block-block%512,last=tip-tip%512;
 if(first>last)return;
 yield first;
 if(first+512<=last)yield first+512;
 if(first+512<last)yield last;
 for(let n=first+1024;n<last;n+=512)yield n;
}
export function pairCosts(request,paid,attempt){
 assert(paid.kind==="payout"&&paid.handle===request.requestId&&paid.to===request.to&&
   paid.units===request.units&&BigInt(paid.units)>0n,"changed");
 if(attempt?.pending)return {pendingFee:true,external:true};
 assert(!attempt||attempt.failed);
 const totalFee=String(BigInt(request.fee)+BigInt(attempt?.fee??0));
 return {totalFee,external:true,...(attempt?{failed:true}:{})};
}

// An outer handleOps call can succeed even when the inner execution reverts.
// Require the actual wallet call from EntryPoint on both RPCs before signing.
export async function verifyRace(intent,checks,clock=()=>performance.now()){
 assert.equal(checks.length,2);
 const start=clock();
 const rows=await Promise.allSettled(checks.map(read=>read()));
 for(const row of rows){
   if(row.status==="rejected")throw row.reason;
   const v=row.value;
   if(v.requester!==intent.sender||v.amount!==intent.handle)throw Error("closedRequest");
   assert.equal(v.execution,"0x");
   assert.equal(v.digest,intent.digest);
   assert.equal(v.nonce,intent.nonce);
 }
 if(clock()-start>5000)throw Error("expired");
 return true;
}
export function payoutStatus(attempt,paid){
 if(attempt.pending)return paid?"paid-pending":"pending";
 if(attempt.failed)return paid?"paid-failed":"check-payout";
 return "self";
}
