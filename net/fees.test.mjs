import {test} from "node:test";
import assert from "node:assert/strict";
import {quote} from "./fees.mjs";
test("estimate, cap and missing balance are independent",()=>{
 assert.deepEqual(quote(0n),{feeBalance:"0",feeEstimate:"96000000000000",feeCap:"225000000000000",required:"225000000000000"});
 assert.equal(quote(225000000000000n).required,"0");
 assert.equal(quote(224999999999999n).required,"1");
 assert.equal(quote(500000000000000n,81000n).feeEstimate,"104100000000000");
 assert.throws(()=>quote(-1n));
});
