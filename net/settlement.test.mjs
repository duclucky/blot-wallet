import test from "node:test";
import assert from "node:assert/strict";
import { ethers as E } from "ethers";
import { settlementGate } from "./settlement.mjs";

const sender = "0x" + "12".repeat(20);
const id = E.id("unshield receipt");
const proof = {
  clearValues: { [id]: 10000n },
  abiEncodedClearValues: E.AbiCoder.defaultAbiCoder().encode(["uint64"], [10000n]),
  decryptionProof: "0x012345",
};
const noCall = () => { throw Error("unexpected side effect"); };

test("public proof is restricted to a verified account and handle, consumed once", async () => {
  const gate = settlementGate();
  const prepare = (s, h) => gate.prepare(s, h, noCall, noCall, noCall);
  await assert.rejects(prepare(sender, id), /changed/);
  assert.throws(() => gate.remember(sender, E.ZeroHash));
  gate.remember(sender, id);
  await assert.rejects(prepare("someone else", id), /changed/);
  await assert.rejects(prepare(sender, E.id("another request")), /changed/);
  await gate.prepare(sender, id, async () => 1, async () => proof, async () => {});
  await assert.rejects(prepare(sender, id), /changed/);
});

test("checks and proof overlap, both must pass before review", async () => {
  const gate = settlementGate();
  gate.remember(sender, id);
  const checks = Promise.withResolvers();
  const simulated = Promise.withResolvers();
  let released = false;
  const request = gate.prepare(sender, id, () => checks.promise, async h => {
    assert.equal(h, id);
    return proof;
  }, async v => {
    assert.deepEqual(v, {handle:id, units:"10000", proof:proof.decryptionProof});
    simulated.resolve();
  }).then(result => { released = true; return result; });
  await simulated.promise;
  assert.equal(released, false);
  checks.resolve("wallet");
  const [state, result] = await request;
  assert.equal(state, "wallet");
  assert.equal(result.units, "10000");
});

test("closed request drains the proof and fails closed even on a successful simulation", async () => {
  const gate = settlementGate();
  gate.remember(sender, id);
  let drained = false;
  await assert.rejects(gate.prepare(sender, id, async () => { throw Error("closedRequest"); },
    async () => proof, async () => { await new Promise(r => setImmediate(r)); drained = true; }), /closedRequest/);
  assert(drained);
  gate.remember(sender,id);
  await assert.rejects(gate.prepare(sender,id,async()=>true,async()=>proof,async()=>{throw Error("settled");}),/settled/);
});

test("invalid public proof, mismatched amount or empty burn cannot reach preflight", async () => {
  for (const patch of [{clearValues:{}},{clearValues:{[id]:0n}},{clearValues:{[id]:1n<<64n}},
    {decryptionProof:"0x"},{decryptionProof:"0x"+"ff".repeat(16385)},{abiEncodedClearValues:E.ZeroHash}]) {
    const gate = settlementGate();
    gate.remember(sender, id);
    let called = false;
    await assert.rejects(gate.prepare(sender,id,async()=>true,async()=>({...proof,...patch}),async()=>{called=true;}));
    assert(!called);
  }
});

test("a receipt for one token cannot unlock public decryption for another",async()=>{
 const gate=settlementGate();
 for(const owner of [true,false]){
  gate.remember(sender,id,owner);
  await assert.rejects(gate.prepare(sender,id,noCall,noCall,noCall,!owner),/changed/);
  await gate.prepare(sender,id,async()=>1,async()=>proof,async()=>{},owner);
 }
});
