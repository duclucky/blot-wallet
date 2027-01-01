import {test} from "node:test";
import assert from "node:assert/strict";
import {lanes,turns,endpoints,purpose,verifier} from "./dns.mjs";
import {matchParams,readPinned} from "./params.mjs";
import {bucket,RPC,relayer} from "./policy.mjs";
test("only built-in Nym HTTPS resolvers are eligible",()=>{
  assert.deepEqual([...endpoints].sort(),["1.1.1.1","8.8.8.8","9.9.9.9"].map(ip=>"https://"+ip+"/dns-query"));
});
// Starts the named requests together and returns the order they reach Nym in.
const arrive=async(use,hosts,limit)=>{
  const turn=turns(limit),seen=[];
  await Promise.all(hosts.map(async h=>{await turn(h,use);seen.push(h)}));
  return seen;
};
test("first requests reach Nym in the order an action waits for them", async()=>{
  // The relayer is asked first here. It still goes after both providers.
  assert.deepEqual(await arrive("read",[relayer,RPC[0],RPC[1]]),[RPC[1],RPC[0],relayer]);
  assert.deepEqual(await arrive("prove",[relayer,RPC[0],verifier,RPC[1]]),[RPC[1],verifier,relayer,RPC[0]]);
});
test("a later request, another service and an action without an order never wait",async()=>{
  const turn=turns(60000);
  await turn(RPC[1],"read");
  await Promise.all([turn(RPC[0],"read"),turn(relayer,"read")]);
  await turn(relayer,"read");await turn(RPC[0],"read");
  const fresh=turns(60000);
  await fresh("public.pimlico.io","prove");await fresh(relayer,"");await fresh(RPC[0]);
});
test("a request whose predecessor is not needed continues after a short limit",async()=>{
  const at=performance.now();
  assert.deepEqual(await arrive("read",[relayer],40),[relayer]);
  assert(performance.now()-at<1000);
});
test("small reads to one provider share a connection and a stuck one is passed",async()=>{
  const lane=lanes(40),seen=[];let free;
  const first=lane(RPC[1],()=>{seen.push("a");return new Promise(r=>{free=r})});
  const second=lane(RPC[1],async()=>{seen.push("b")});
  await lane(RPC[0],async()=>{seen.push("other provider")});
  await lane(relayer,async()=>{seen.push("relayer")});
  assert.deepEqual(seen,["a","other provider","relayer"]);
  free();await Promise.all([first,second]);
  assert.equal(seen.at(-1),"b");
  const stuck=lane(RPC[1],()=>new Promise(()=>{})),at=performance.now();
  await lane(RPC[1],async()=>{seen.push("c")});
  assert.equal(seen.at(-1),"c");assert(performance.now()-at<1000);void stuck;
  await assert.rejects(lanes()(RPC[0],async()=>{throw Error("offline")}),/offline/);
});
test("only an action that decrypts is ordered for the decryption service",()=>{
  for(const task of [undefined,{action:"fees"},{action:"status"},{action:"connect"},{action:"scan"},{action:"submit"},{action:"activate"},{action:"assetReview",kind:"bnb"}])
    assert.equal(purpose(task),"");
  assert.equal(purpose({action:"balance"}),"read");
  assert.equal(purpose({action:"review"}),"prove");
  assert.equal(purpose({action:"assetReview",kind:"unshield"}),"prove");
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
