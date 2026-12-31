import {test} from "node:test";
import assert from "node:assert/strict";
import {resolver,endpoints} from "./dns.mjs";
import {matchParams,readPinned} from "./params.mjs";
import {bucket,RPC,relayer} from "./policy.mjs";
test("only built-in Nym HTTPS resolvers are eligible",()=>{
  assert.deepEqual([...endpoints].sort(),["1.1.1.1","8.8.8.8","9.9.9.9"].map(ip=>"https://"+ip+"/dns-query"));
});
test("each tunnel prioritizes BSC and shares one concurrent lookup per public origin", async()=>{
  const calls=[];
  const tunnel={mixDNS: async name => calls.push(name)};
  const run=resolver(tunnel);
  await run(RPC[0],false);
  assert.deepEqual(calls,[]);
  await Promise.all([...RPC, RPC[1],relayer].map(h=>run(h,true)));
  assert.deepEqual(calls,[RPC[1],RPC[0]]);
  await resolver(tunnel)(RPC[1],true);
  assert.equal(calls.length,4);
});
test("failed lookups are not retained or routed to a separate resolver", async()=>{
  let count=0;
  const run=resolver({mixDNS:async name=>{if(name===RPC[1]){count++;throw Error("offline");}}});
  await run(RPC[1],true);
  await run(RPC[1],true);
  assert.equal(count,2);
});
test("both current public identifiers are required, including after rotation",()=>{
  const obj=(dataId,path)=>({dataId,urls:["https://"+bucket+"/"+path]});
  const pk=obj("1809251394333065553493296640760748560207343510400633813116524750123642650627","key");
  const crs=obj("2261564242916331941866620800950935700259179388000792266395655937654553313284","crs");
  const response={fheKeyInfo:[{fhePublicKey:pk}],crs:{2048:crs}};
  assert.equal(matchParams(response).size,2);
  const old=crs.dataId;
  crs.dataId="new";
  assert.equal(matchParams(response).size,0);
  crs.dataId=old;
  pk.urls[0]=crs.urls[0];
  assert.equal(matchParams(response).size,0);
  pk.urls[0]="https://"+bucket+".invalid/key";
  assert.equal(matchParams(response).size,0);
  assert.equal(matchParams(null).size,0);
});
test("never supply wrong or partial local bytes to the SDK",()=>{
  assert.equal(readPinned("publicKeyBytes",Buffer.alloc(33018).toString("base64")),undefined);
  assert.equal(readPinned("crsBytes",Buffer.alloc(49152).toString("base64"),()=>null),undefined);
  assert.equal(readPinned("crsBytes","AA==",()=>null),undefined);
});
import { codeHashCall, checkCodeHashes } from "./codehash.mjs";
test("discarded code fingerprint simulation has no recipient or value",()=>{
  const a="0x"+"11".repeat(20), b="0x"+"22".repeat(20);
  assert.deepEqual(codeHashCall(a,b),{data:"0x73"+a.slice(2)+"3f60005273"+b.slice(2)+"3f60205260406000f3"});
  assert.throws(()=>codeHashCall(a+"ff",b));
});
test("wrong order, empty, extra and altered code fingerprints fail closed",()=>{
  const a="0x"+"11".repeat(32), b="0x"+"22".repeat(32);
  const v=a+b.slice(2);
  checkCodeHashes(v,a,b);
  for(const bad of [null,undefined,"0x",v+"00",v.slice(0,-2),b+a.slice(2),a+a.slice(2),"0x"+"00".repeat(64)])
    assert.throws(()=>checkCodeHashes(bad,a,b),/conflict/);
});
test("permit warmup resolves only the existing relayer inside the same tunnel",async()=>{
  const seen=[];
  const run=resolver({mixDNS: async host=>seen.push(host)});
  await run(RPC[0],false,false);
  assert.deepEqual(seen,[]);
  await run(RPC[0],false,true);
  await run(RPC[1],false,true);
  await run(relayer,false,false);
  assert.deepEqual(seen,[relayer]);
});
