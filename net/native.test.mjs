import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {ml_dsa65} from "@noble/post-quantum/ml-dsa.js";
import {together} from "./parallel.mjs";
import {tag} from "./policy.mjs";

test("drain all work even after an early error before accepting a new signature",async()=>{
  let done=false;
  await assert.rejects(together([
    Promise.reject(Error("offline")),
    new Promise(resolve=>setTimeout(()=>{done=true;resolve(true)},15))
  ]),/offline/);
  assert(done);
  assert.deepEqual(await together([Promise.resolve(2),1]),[2,1]);
});
test("pinned SDK and ML-DSA-65 signature interface",()=>{
  const meta=JSON.parse(readFileSync("node_modules/@zama-fhe/sdk/package.json"));
  assert.equal(meta.version,"4.0.0-alpha.28");
  const {publicKey,secretKey}=ml_dsa65.keygen();
  const message=new Uint8Array([97]);
  const signature=ml_dsa65.sign(message,secretKey);
  assert.equal(publicKey.length,1952);
  assert.equal(signature.length,3309);
  assert(ml_dsa65.verify(signature,message,publicKey));
});
test("broker and worker profiles reject direct sockets",()=>{
  for(const flags of [["--allow-child-process"],["--allow-worker"],[]]){
    const r=spawnSync(process.execPath,["--permission",...flags,"-e",
      'const s=require("net").connect(1,"127.0.0.1");s.on("error",e=>process.exit(e.code==="ERR_ACCESS_DENIED"?0:2));s.on("connect",()=>process.exit(3));'
    ],{timeout:5000});
    assert.equal(r.status,0);
  }
});
test("gateway policy rejects unexpected RPC, non-TLS and unapproved domains",()=>{
  const chain=JSON.stringify({method:"eth_chainId"});
  for(const url of ["https://evil.invalid","https://bsc-testnet.bnbchain.org.evil.invalid","http://bsc-testnet.bnbchain.org/","https://bsc-testnet.bnbchain.org:8888/"]){
    assert.throws(()=>tag(url,"POST",chain));
  }
  assert.throws(()=>tag("https://bsc-testnet.bnbchain.org/","POST",JSON.stringify({method:"eth_sendTransaction"})));
});
