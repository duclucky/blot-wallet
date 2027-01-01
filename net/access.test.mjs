// Read access is prepared while the account is still being checked. These cases
// run the real engine and Zama SDK against a simulated chain, without sockets.
import {test} from "node:test";
import assert from "node:assert/strict";
import {wallet,Chain,start,tmp,E} from "./lockout-chain.mjs";
import {to,opts} from "./lockout-cases.mjs";
const ask={balance:{action:"balance"},review:{action:"review",to,amount:"1"},
  unshield:{action:"assetReview",kind:"unshield",amount:"1",automatic:true,priority:true,ownerOnly:false}};
async function read(action,options){
  const c=new Chain(wallet(),{permits:true,slow:700,handle:E.id("balance"),...options}),s=start(c,tmp());
  try{const r=await s.run(ask[action]);return {failure:r.failure,order:c.order,second:c.order.findIndex(x=>!x.startsWith("sign")&&x!==c.primary),sign:c.order.indexOf("sign permit")};}
  finally{s.stop();}
}
test("read access is signed only after the second provider confirms the account",opts,async()=>{
  await Promise.all(Object.keys(ask).map(async action=>{
    const r=await read(action,{});
    // The relayer is not simulated, so the read itself cannot finish here.
    assert(r.sign>0,action+" never asked for the permit: "+r.failure);
    assert(r.second>=0&&r.sign>r.second,action+" signed before the second provider answered");
    // The permit was ready: its public reads had been answered before that.
    assert(r.order.slice(0,r.second).filter(x=>x!=="sign permit").length>=4,"the reads did not run together");
  }));
});
test("nothing is signed for an account that is inactive, or that one provider disputes",opts,async()=>{
  await Promise.all(Object.keys(ask).flatMap(action=>[
    read(action,{active:false,nonce:0n}).then(r=>{assert.equal(r.failure,"inactive");assert.equal(r.sign,-1);}),
    read(action,{lieCode:true}).then(r=>{assert(r.failure);assert.equal(r.sign,-1,"signed for a disputed account");}),
  ]));
});
test("a payment without funds or fees is refused before any signature",opts,async()=>{
  const [empty,poor]=await Promise.all([read("review",{handle:E.ZeroHash}),read("review",{native:0n,deposit:0n})]);
  assert.equal(empty.failure,"empty");assert.equal(empty.sign,-1);
  assert.equal(poor.failure,"sponsor");assert.equal(poor.sign,-1);
});
