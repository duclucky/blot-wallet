import test from "node:test";
import assert from "node:assert/strict";
import {payoutWindows, pairCosts, verifyRace, payoutStatus} from "./adaptive.mjs";

test("late receipts are searched without skipping middle windows",()=>{
 assert.deepEqual([...payoutWindows(513,2600)],[512,1024,2560,1536,2048]);
 assert.deepEqual([...payoutWindows(513,820)],[512]);
});
test("account for races without claiming an uncertain fee as a saving",()=>{
 const paid={units:"10000",handle:"abc",to:"me",kind:"payout"};
 const request={requestId:"abc",to:"me",units:"10000",fee:"800"};
 assert.deepEqual(pairCosts(request,paid,null),{totalFee:"800",external:true});
 assert.deepEqual(pairCosts(request,paid,{pending:true}),{pendingFee:true,external:true});
 assert.deepEqual(pairCosts(request,paid,{failed:true,fee:"140"}),{totalFee:"940",external:true,failed:true});
 for(const key of ["units","handle","to","kind"])assert.throws(()=>pairCosts(request,{...paid,[key]:"wrong"},null));
});

test("priority needs two fresh successful wallet calls for exactly this request",async()=>{
 const intent={sender:"self",handle:"h",nonce:"19",digest:"d"};
 const ok={requester:"self",amount:"h",nonce:"19",digest:"d",execution:"0x"};
 assert.equal(await verifyRace(intent,[async()=>ok,async()=>ok]),true);
 for(const field of Object.keys(ok)){
   await assert.rejects(verifyRace(intent,[async()=>ok,async()=>({...ok,[field]:"bad"})]));
 }
 await assert.rejects(verifyRace(intent,[async()=>ok]));
 await assert.rejects(verifyRace(intent,[async()=>ok,async()=>{throw Error("offline")}]));
 let n=0;
 await assert.rejects(verifyRace(intent,[async()=>ok,async()=>ok],()=>n++*5500));
});
test("a paid request is distinct from the outcome of a competing attempt",()=>{
 assert.equal(payoutStatus({pending:true},true),"paid-pending");
 assert.equal(payoutStatus({failed:true},true),"paid-failed");
 assert.equal(payoutStatus({failed:true},false),"check-payout");
 assert.equal(payoutStatus({pending:true},false),"pending");
 assert.equal(payoutStatus({},false),"self");
});
