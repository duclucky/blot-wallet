import { test } from "node:test";
import assert from "node:assert/strict";
import { ZeroHash } from "ethers";
import { beginAcl, useAcl } from "./acl.mjs";

const user = "0x"+"11".repeat(20), h = "0x"+"32".repeat(32);
const yes = "0x"+"0".repeat(63)+"1";
const nope = () => { throw Error("unexpected RPC"); };

test("each live ACL read is shared once with the exact SDK call inside one verification", async()=>{
  const calls=[];
  const acl=beginAcl({request:async r=>{calls.push(r); return yes;}},user,[h,h,ZeroHash],()=>{});
  await acl.done;
  assert.equal(calls.length,2);
  assert.throws(()=>useAcl(calls[0],nope));
  await acl.run(async()=>{
    for (const r of calls) {
      const call=r.params[0];
      for(const params of [[call,"pending"],[{...call,gas:"0x1"},"latest"],[{...call,to:user},"latest"]])
        assert.equal(useAcl({...r,params},()=>false),false);
      assert.equal(await useAcl(structuredClone(r),nope),yes);
      assert.throws(()=>useAcl(r,nope));
    }
  });
  assert.throws(()=>useAcl(calls[0],nope));
});
test("a denied, malformed or failed live ACL check cannot release a POST", async()=>{
  for(const request of [async()=>ZeroHash,async()=>"0x1",async()=>{throw Error("offline");}]){
    const acl=beginAcl({request},user,[h],()=>{});
    await assert.rejects(acl.done);
  }
});
