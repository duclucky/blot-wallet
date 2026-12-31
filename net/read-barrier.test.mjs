import { test } from "node:test";
import assert from "node:assert/strict";
import { blockReceipt, inCanonicalBlock } from "./canonical.mjs";
import { guardedRead, authorizePost, unmodified } from "./read-barrier.mjs";

const blockHash = "0x"+"a1".repeat(32), hash = "0x"+"3a".repeat(32);
const header = {number:"0x100",hash:blockHash,transactions:[blockHash,hash]};
const receipt = {blockHash,blockNumber:256,index:1,hash,handle:"transfer"};
const snapshot = {nonce:"4", active:true, h:"balance"};
const operation = {nonce:"3",hash};
const expected = {hash,balance:"balance",handle:"transfer"};

test("a known receipt requires the original block, height, index and tx hash",()=>{
  assert(inCanonicalBlock(header,receipt));
  for(const invalid of [null, {}, {...header,number:"256"},{...header,number:"0x101"},
    {...header,hash}, {...header,transactions:[hash]}, {...header,transactions:[hash,blockHash]},
    {...header,transactions:[]}]) assert(!inCanonicalBlock(invalid,receipt));
  assert(!inCanonicalBlock(header,{...receipt,index:-1}));
  assert(!inCanonicalBlock(header,{...receipt,index:"1"}));
});

test("no POST or result release if the chain observation conflicts with the prepared handles",async()=>{
  unmodified(snapshot,receipt,operation,expected);
  for (const s of [{active:false},{nonce:"3"},{h:"new"}])
    assert.throws(()=>unmodified({...snapshot,...s},receipt,operation,expected));
  for(const r of [{hash:blockHash},{handle:"new"}])
    assert.throws(()=>unmodified(snapshot,{...receipt,...r},operation,expected));
  assert.throws(()=>unmodified(snapshot,receipt,{...operation,hash:blockHash},expected));
  let sent=0;
  await assert.rejects(guardedRead(Promise.reject(Error("state")),async()=>{
    await authorizePost(); sent++;
  }),/changed/);
  await assert.rejects(guardedRead(Promise.reject(Error("state")),async()=>0),/changed/);
  assert.equal(sent,0);
});

test("the SDK can start reads early, but each operation gets at most one confirmed POST",async()=>{
  const {promise,resolve}=Promise.withResolvers();
  const events=[];
  const result=guardedRead(promise,async()=>{
    events.push("acl");
    await authorizePost();
    events.push("post");
    await assert.rejects(authorizePost(),/changed/);
    return 42;
  });
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(events,["acl"]);
  resolve();
  assert.equal(await result,42);
  assert.deepEqual(events,["acl","post"]);
});

test("late SDK tasks cannot post after the action returns",async()=>{
  let late;
  await guardedRead(Promise.resolve(),async()=>{
    late=new Promise(resolve=>setImmediate(()=>resolve(authorizePost())));
  });
  await assert.rejects(late,/changed/);
});

test("the block lookup must identify the only matching receipt and the right index",()=>{
  const row={transactionIndex:"0x1",transactionHash:hash,blockHash,blockNumber:"0x100"};
  assert.equal(blockReceipt([{},row],receipt),row);
  for(const bad of [null,{},[],[row],[row,row],[{},null],[{}, {...row,transactionIndex:"0x0"}],
    [{},{...row,transactionHash:blockHash}],[{},{...row,blockHash:hash}],
    [{},{...row,blockNumber:"0xff"}]]) {
    assert.throws(()=>blockReceipt(bad,receipt),/conflict/);
  }
});
