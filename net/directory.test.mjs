import {test} from "node:test";
import assert from "node:assert/strict";
import {directory,files} from "./directory.mjs";
const ask=([url,type])=>new Request(url,{headers:{accept:type}});
const server=(reply=()=>new Response("list"))=>{const seen=[];return {seen,fetch:async(input,options)=>{seen.push(String(input?.url??input));return reply(input,options)}}};
test("only Nym's own public lists are asked for early, without anything about the wallet",async()=>{
  const s=server();directory(s.fetch);await null;
  assert.deepEqual(s.seen,files.map(([url])=>url));
  for(const [url] of files){const u=new URL(url);assert.equal(u.origin,"https://validator.nymtech.net");assert(!/0x|address|wallet/i.test(u.pathname+u.search));}
});
test("the client's own request receives the early answer once",async()=>{
  const s=server(),get=directory(s.fetch);
  assert.equal(await (await get(ask(files[0]))).text(),"list");
  assert.equal(s.seen.length,files.length);
  await get(ask(files[0]));
  assert.equal(s.seen.length,files.length+1);
});
test("another address, method or format always goes out as asked",async()=>{
  const s=server(),get=directory(s.fetch);await null;
  await get("https://validator.nymtech.net/api/v2/nym-nodes/described?page=1");
  await get(files[5][0],{method:"POST",body:"x",headers:{accept:files[5][1]}});
  await get(files[5][0],{headers:{accept:"text/plain"}});
  assert.equal(s.seen.length,files.length+3);
});
test("a failed, refused or old early answer is asked for again",async()=>{
  let n=0,clock=0;
  const s=server(()=>{n++;if(n===1)throw Error("offline");return new Response("list",{status:n===2?503:200})}),get=directory(s.fetch,()=>clock);
  for(const i of [0,1])assert.equal((await get(ask(files[i]))).status,200);
  clock=30000;
  await get(ask(files[2]));
  assert.equal(s.seen.length,files.length+3);
});
