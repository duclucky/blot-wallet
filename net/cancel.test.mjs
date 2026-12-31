// Second half of the lockout suite. A separate file so both run in parallel.
import {test} from "node:test";
import assert from "node:assert/strict";
import {E} from "./lockout-chain.mjs";
import {pay,free,to,opts} from "./lockout-cases.mjs";
test("cancellation",opts,async t=>{await Promise.all([
  t.test("a refused operation can be cancelled and frees the wallet",async()=>{
    const r=await pay({rejectSend:true},s=>s.run({action:"release",confirmed:true}));free(r);
    assert.equal(r.sent.failure,"pending");assert.equal(r.extra.cancelled,true);
    assert.equal(r.c.nonce,6n);assert.equal(r.rows[0].failed,true);
    // Bundlers require a higher price to replace a queued operation.
    assert(r.c.prices[1]>=r.c.prices[0]*11n/10n);
  }),
  t.test("an executed original wins over its cancellation",async()=>{
    const r=await pay({rejectSend:true},(s,c)=>{c.mine({digest:c.held});return s.run({action:"release",confirmed:true})});free(r);
    assert.equal(r.extra.settled,true);assert.equal(r.c.nonce,6n);assert.equal(r.rows[0].failed,false);
  }),
  t.test("a nonce used on another device closes the local record",async()=>{
    const r=await pay({rejectSend:true},(s,c)=>{c.mine({digest:E.id("other device")});return s.run({action:"release",confirmed:true})});free(r);
    assert.equal(r.extra.failure,"superseded");assert.equal(r.c.nonce,6n);
  }),
  t.test("a nonce used elsewhere is found weeks later, in bounded windows",async()=>{
    const r=await pay({rejectSend:true},(s,c)=>{c.mine({digest:E.id("other device")});c.later=2500000;return s.run({action:"release",confirmed:true})});free(r);
    assert.equal(r.extra.failure,"superseded");
    assert(r.c.lookups.length>50&&r.c.lookups.every(x=>x.span<50000));
  }),
  t.test("a silent or lying history node never closes a payment",async()=>{
    for(const fault of [{historyDown:true},{historyLies:true}]){
      const r=await pay({rejectSend:true,...fault},(s,c)=>{c.mine({digest:E.id("other device")});return s.run({action:"release",confirmed:true})});
      assert.equal(r.extra.failure,"pending");assert.equal(r.next.failure,"assetPending");assert.equal(r.rows[0].pending,true);
    }
  }),
  t.test("a payment the bundler forgot is found through history",async()=>{
    const r=await pay({forgets:true});free(r);
    assert.equal(r.sent.kind,"bnb");assert(r.c.lookups.every(x=>x.topics.length===2),"the account must not be named");
  }),
  t.test("a receipt is not recorded before its block is final",async()=>{
    const r=await pay({finalLag:5},async(s,c)=>{const open=(await s.run({action:"assetLog"})).rows[0].pending;c.finalLag=0;return {open,after:await s.run({action:"assetCheck",nonce:"5"})}});free(r);
    assert.equal(r.sent.failure,"pending");assert.equal(r.extra.open,true);assert.equal(r.extra.after.kind,"bnb");
  }),
  t.test("cancellation needs explicit confirmation and an open payment",async()=>{
    const r=await pay({},async s=>[await s.run({action:"release",confirmed:true}),await s.run({action:"release"})]);
    assert.deepEqual(r.extra.map(x=>x.failure),["unknown","unknown"]);
  }),
])});
