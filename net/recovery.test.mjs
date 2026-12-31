import { test } from "node:test";
import assert from "node:assert/strict";
import { RoutePool, replayable } from "./recovery.mjs";
const read = {
  url: "https://bsc-testnet.bnbchain.org/",
  method: "POST",
  headers: {},
  body: JSON.stringify({ method: "eth_chainId" }),
};
test("only read-only operations may be retried", () => {
  for (const kind of [
    "eth_call",
    "eth_chainId",
    "eth_call+eth_getCode",
    "keyVerifier:eth_call",
    "input-proof-poll",
    "user-decrypt-poll",
    "keyurl",
    "keyBytes",
  ])
    assert(replayable(kind));
  for (const kind of [
    "eth_sendRawTransaction",
    "eth_call+eth_sendRawTransaction",
    "user-decrypt",
    "input-proof",
    "other",
  ])
    assert(!replayable(kind));
});
test("a dead tunnel does not fail a payment review that is still only reading", async () => {
  // Seen live: the bundler's own reads were in flight when the tunnel was replaced.
  const bundler = (method,params=[]) => ({ ...read, url: "https://public.pimlico.io/v2/97/rpc", body: JSON.stringify({ method, params }) });
  const reads = [read, bundler("eth_chainId"), bundler("eth_supportedEntryPoints"), bundler("eth_getUserOperationReceipt",["0x"+"ab".repeat(32)])];
  let opens = 0;
  const pool = new RoutePool(() => {
    const dead = ++opens === 1, waiting = [];
    return {
      request: (q) => dead ? new Promise((_, fail) => { waiting.push(fail); if (waiting.length === reads.length) fail(Error("timeout")); }) : Promise.resolve({ status: 200 }),
      close() { for (const fail of waiting) fail(Error("closed")); },
    };
  });
  const answers = await Promise.all(reads.map((q) => pool.run(q)));
  assert(answers.every((r) => r.status === 200));
  assert.equal(opens, 2);
  pool.close();
});
test("shared restart on failure, no fallback to direct fetch", async () => {
  let opens = 0,
    stops = 0;
  const pool = new RoutePool(() => {
    const n = ++opens;
    return {
      async request() {
        if (n === 1) throw Error("timeout");
        return { status: 200 };
      },
      close() {
        stops++;
      },
    };
  });
  const a = await Promise.all([pool.run(read), pool.run(read)]);
  assert.equal(opens, 2);
  assert.equal(stops, 1);
  assert(a.every((r) => r.status === 200));
  pool.close();
  assert.equal(stops, 2);
});
test("a failed submission or proof is never replayed", async () => {
  // Raw transactions never leave the broker. A user operation is sent once.
  for (const q of [
    { ...read, body: JSON.stringify({ method: "eth_sendRawTransaction" }), expect: 0 },
    { ...read, url: "https://public.pimlico.io/v2/97/rpc", body: JSON.stringify({ method: "eth_sendUserOperation", params: [{}, "0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108"] }) },
    { ...read, url: "https://relayer.testnet.zama.org/v2/input-proof" },
    { ...read, url: "https://relayer.testnet.zama.org/v3/user-decrypt" },
  ]) {
    let sent = 0;
    const pool = new RoutePool(() => ({
      request() {
        sent++;
        throw Error("lost acknowledgement");
      },
      close() {},
    }));
    await assert.rejects(pool.run(q));
    assert.equal(sent, q.expect ?? 1);
    pool.close();
  }
});
test("bounded retries fail closed and disallowed origins never open a route", async () => {
  let opens = 0;
  const pool = new RoutePool(() => {
    opens++;
    return {
      request() {
        throw Error("lost");
      },
      close() {},
    };
  });
  await assert.rejects(pool.run({ ...read, url: "https://invalid.local/" }));
  assert.equal(opens, 0);
  await assert.rejects(pool.run(read));
  assert.equal(opens, 2);
  pool.close();
});

test("an opted-in idle watch replaces its own lost gateway only once",()=>{
  let opened=0,closed=0;
  const pool=new RoutePool(()=>{opened++;return {close:()=>closed++}});
  pool.prepare();
  pool.idleLoss(1);
  assert.equal(opened,1);
  pool.armed=true;
  pool.idleLoss(1);
  assert.deepEqual([opened,closed],[2,1]);
  pool.idleLoss(2);
  pool.armed=true;
  pool.idleLoss(1);
  assert.equal(opened,2);
  pool.close();
  pool.idleLoss(2);
  assert.deepEqual([opened,closed],[2,2]);
});
test("an HTTP failure from a scan endpoint does not discard a working Nym connection",async()=>{
  let opened=0,calls=0;
  const pool=new RoutePool(()=>{opened++;return {
    request:async()=>({status:++calls===1?503:200}),close(){}};
  });
  assert.equal((await pool.run({...read,action:"scan"})).status,200);
  assert.deepEqual([opened,calls],[1,2]);
  pool.close();
});
