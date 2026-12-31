import {test} from "node:test";
import assert from "node:assert/strict";
import {ZeroHash} from "ethers";
import {earlyInclusion} from "./inclusion.mjs";
import {withPublicAcl,useAcl,publicAclWindow} from "./acl.mjs";
const hash="0x"+"22".repeat(32);
const yes="0x"+"0".repeat(63)+"1";
const skip=async()=>{};
test("EntryPoint hint starts verification before ack, then drains ack",async()=>{
  const ack=Promise.withResolvers();
  const hits=[];
  const answer=await earlyInclusion(ack.promise,async()=>hash,async()=>hits.push("late"),
    async h=>{assert.equal(h,hash);ack.resolve();return 1;},s=>hits.push(s),ms=>ms===1600?ack.promise:skip());
  assert.equal(answer,1);
  assert.deepEqual(hits,["hint-entrypoint"]);
});
test("fast bundler hint cannot bypass a failed receipt check or leave a pending hint",async()=>{
  const slow=Promise.withResolvers();
  let done=false;
  await assert.rejects(earlyInclusion(Promise.resolve(),async()=>{await slow.promise;done=true;return hash;},
    async()=>hash,async()=>{slow.resolve();throw Error("conflict");},skip,skip),/conflict/);
  assert(done);
});
test("empty and malformed hints fall back once",async()=>{
  let called=0;
  await earlyInclusion(Promise.resolve(),async()=>ZeroHash,async()=>"0x12",
    async h=>{assert.equal(h,undefined);called++;},skip,skip);
  assert.equal(called,1);
});
test("public ACL result is available only once for this exact request",async()=>{
  let request;
  const fallback=()=>false;
  const result=await withPublicAcl({request:r=>{request=r;return Promise.resolve(yes);}},hash,skip,async()=>{
    assert.equal(useAcl({...request,params:[request.params[0],"pending"]},fallback),false);
    assert.equal(await useAcl(request,fallback),yes);
    assert.equal(useAcl(request,fallback),false);
    return 9;
  });
  assert.equal(result,9);
  assert.equal(useAcl(request,fallback),false);
});
test("negative or failed ACL cannot return a payout even on SDK mismatch",async()=>{
  for(const request of [async()=>ZeroHash,async()=>{throw Error("unverified");}]){
    await assert.rejects(withPublicAcl({request},hash,skip,async()=>true),/unverified/);
  }
});

test("a slow ack does not block a bundler hint, but is drained",async()=>{
  const ack=Promise.withResolvers();
  let checked=false;
  const answer=await earlyInclusion(ack.promise,async()=>undefined,async()=>hash,async h=>{
    assert.equal(h,hash);checked=true;ack.resolve();return 2;
  },skip,skip);
  assert(checked);
  assert.equal(answer,2);
});
test("only the next matching continuation shares the public ACL read",async()=>{
  let now=0,calls=0,r;
  const client={request:async x=>{calls++;r=x;return yes;}};
  const window=publicAclWindow(client,skip,()=>now);
  window.prime("me",hash);
  window.prime("me",hash);
  assert.equal(calls,1);
  const entry=window.take("me",hash);
  assert(entry);
  assert.equal(window.take("me",hash),undefined);
  assert.equal(await withPublicAcl(client,hash,skip,()=>useAcl(r,()=>false),entry),yes);
  assert.equal(calls,1);
  for(const [who,h] of [["other",hash],["me",ZeroHash],["me",null]]){
    window.prime("me",hash);
    assert.equal(window.take(who,h),undefined);
    assert.equal(window.take("me",hash),undefined);
  }
  window.prime("me",hash);now=5000;
  assert.equal(window.take("me",hash),undefined);
});
test("a failed early read never confers authority",async()=>{
  const client={request:async()=>{throw Error("RPC unavailable");}};
  const window=publicAclWindow(client,skip);
  window.prime("me",hash);
  await assert.rejects(withPublicAcl(client,hash,skip,async()=>true,window.take("me",hash)),/RPC unavailable/);
});
