import { randomBytes,createHash,createCipheriv,createDecipheriv } from "node:crypto";
import assert from "node:assert/strict";
export function storage(secret,address){
  assert(/^[a-f0-9]{64}$/.test(secret));
  const key=Buffer.from(secret,"hex");
  const prefix="op-"+address+"-";
  const tag=createHash("sha3-256").update(key).digest("hex");
  const credit="credit-"+address+"-";
  const asset="asset-"+address+"-";
  const convert=name=>name.startsWith(asset)?"assets-"+tag+"-"+name.slice(asset.length):name.startsWith(credit)?"credit-"+tag+"-"+name.slice(credit.length):name.startsWith(prefix)? "v2-"+tag+"-"+name.slice(prefix.length) : "activation-"+tag+(name.endsWith("-receipt")?"-receipt":"");
  const encode=(name,obj)=>{
    const iv=randomBytes(12);
    const c=createCipheriv("chacha20-poly1305",key,iv,{authTagLength:16});
    c.setAAD(Buffer.from(name));
    return {version:2,body:Buffer.concat([iv,c.update(JSON.stringify(obj)),c.final(),c.getAuthTag()]).toString("hex")};
  };
  const decode=(name,value)=>{
    assert.equal(value.version,2);
    const bytes=Buffer.from(value.body,"hex");
    const c=createDecipheriv("chacha20-poly1305",key,bytes.subarray(0,12),{authTagLength:16});
    c.setAAD(Buffer.from(name));c.setAuthTag(bytes.subarray(-16));
    return JSON.parse(Buffer.concat([c.update(bytes.subarray(12,-16)),c.final()]).toString());
  };
  return {convert,encode,decode};
}
