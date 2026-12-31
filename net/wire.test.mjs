import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { decode } from "./wire.mjs";

test("HTTP codecs recover the exact bytes before the SDK sees them",()=>{
  const data=Buffer.from("ABC0123456789".repeat(6000));
  assert.deepEqual(decode(data,"identity"),data);
  for(const [name,compress] of [["gzip",gzipSync],["br",brotliCompressSync]]){
    const encoded=compress(data);
    assert.deepEqual(decode(encoded,name),data);
    assert.throws(()=>decode(encoded.subarray(0,3),name));
    assert.throws(()=>decode(compress(Buffer.alloc(2097153)),name));
  }
  assert.throws(()=>decode(data,"gzip, br"));
});
