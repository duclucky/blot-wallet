import { createInterface } from "node:readline";
import { permitSession } from "./permit-check.mjs";
import { emit } from "./link.mjs";
import * as R from "./runtime.mjs";
import assert from "node:assert/strict";
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const read = async () => {
  const x = await lines.next();
  return x.done ? null : JSON.parse(x.value);
};
export async function ask(challenge, digest, details) {
  emit({ challenge, digest, details });
  const ans = await read();
  assert(ans);
  return ans;
}
let step;
function mark(s) {
  step = s;
  emit({ step });
}
const begin = permitSession();
let engine;
for (;;) {
  const task = await read();
  if (!task) break;
  try {
    const scoped = begin(task);
    mark("network");

    const { p, q } = R;
    if(task.action==="scan"){
      const {scan,archiveWidths,delta}=await import("./inbox.mjs");
      const forward=!task.older && !task.latest && task.cursor>0;
      const read=nodes=>forward?
        delta(nodes,R.E.getAddress(task.address),task.cursor,task.previous,task.width):
        scan(nodes,R.E.getAddress(task.address),task.cursor,task.previous,task.older,task.width??512,task.latest??false);
      const result=task.older ? await read(archiveWidths.includes(task.width)?R.bulkNodes:R.archiveNodes) :
        forward && task.width>5000 ? await read(R.bulkNodes) : await read(R.scanNodes).catch(error=>{
        if(error.code!=="H0S200_4444")throw error;
        return read(forward?R.bulkNodes:R.archiveNodes);
      });
      emit({answer:result});continue;
    }
    if (["connect","proof","probe"].includes(task.action)) {
      const { checkChains } = await import("./network.mjs");
      await checkChains();
    }
    if (task.action === "connect") {
      // Give the two cold RPC checks priority over optional public FHE material.
      emit({answer:{chain:97,connected:true}});
      void import("./network.mjs").then(n=>n.preparePublicKey()).catch(()=>{});
      continue;
    }
    if (task.action === "proof") {
      const { encrypt } = await import("./network.mjs");
      mark("encrypt");
      const [h, proof] = await encrypt(R.E.getAddress(task.address), 1000n);
      emit({
        answer: { fingerprint: R.E.id(h), bytes: R.E.dataLength(proof) },
      });
      continue;
    }
    if (task.action === "probe") {
      const [code, code2] = await Promise.all([
        p.getCode(task.address),
        q.getCode(task.address),
      ]);
      assert.equal(code, code2);
      emit({ answer: { chain: 97, active: code !== "0x" } });
      continue;
    }
    if(task.journalKey){
      (await import("./network.mjs")).protect(task.journalKey,task.address);
      delete task.journalKey;
    }
    engine ??= (await import("./engine.mjs")).session(ask, mark);
    const answer = ["assetReview","proveReview","review","verify","balance","prepareRead","detail"].includes(task.action)
      ? await scoped(() => engine(task), mark)
      : await engine(task);
    emit({ answer });
  } catch (e) {
    const known = [
      "rejected","cancelled","superseded","registry","closedRequest","allowance","zeroBurn","assetPending","gasReserve",
      "reorg",
      "range",
      "recipient",
      "amount",
      "network",
      "empty",
      "changed",
      "expired",
      "credit", "creditPending",
      "sponsor",
      "bundler",
      "pending",
      "funds",
      "unknown",
      "conflict",
      "inactive",
      "balance",
      "gas",
      "reverted",
      "consent",
      "statement",
    ];
    const failure = task.action==="scan" && /S429_/.test(String(e.code)) ? "throttled" :
      task.action==="scan" && e.name==="AssertionError" ? "conflict" :
      known.includes(e.message) ? e.message : "unverified";
    emit({
      error: e.name,
      stage: step,
      code: String(e.code || "").slice(0, 32),
      at: e.stack
        ?.split("\n")
        .filter((s) => s.includes("engine.mjs"))
        .map((s) => s.split("/").pop())
        .slice(0, 3),
    });
    const faults=[];
    for(let cause=e; cause && faults.length<5; cause=cause.cause) {
      const safe=x=>/^[a-z0-9_]{1,48}$/i.test(String(x))?String(x):"other";
      faults.push({type:safe(cause.name),code:safe(cause.code),
        frames:[...String(cause.stack).matchAll(/engine\.mjs:(\d+):(\d+)/g)].slice(0,5).map(m=>m[1]+":"+m[2])});
    }
    if(task.action==="scan" && /^H-?\dS\d+_[\w]+$/.test(String(e.code)))emit({step:"history-provider",code:e.code});
    emit({ failure, stage:step, faults, ...(failure==="throttled"?{retrySeconds:Math.min(86400,e.retrySeconds||90)}:{}) });
  }
}

process.exit(0);
