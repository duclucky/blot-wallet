import {test} from "node:test";
import assert from "node:assert/strict";
import {ethers as E} from "ethers";
import {credit,creditOp,verifyWithdrawal,withdrawCap} from "./credit.mjs";
import {rpcOp} from "./bundler.mjs";
import {EP,pack} from "./common.mjs";
import {storage} from "./private-journal.mjs";
const sender="0x"+"11".repeat(20), other="0x"+"22".repeat(20);
test("credit above the withdrawal reserve goes back only to its own account",()=>{
 assert.equal(withdrawCap,64000000000000n);
 const amount=90000000000000n;
 const op=creditOp(sender,"7",String(amount));
 const r=rpcOp(op,"withdraw");
 assert.equal(op.callData,pack(EP,credit.encodeFunctionData("withdrawTo",[sender,amount])));
 assert.equal(BigInt(r.verificationGasLimit)+BigInt(r.preVerificationGas)+BigInt(r.callGasLimit),640000n);
 assert.equal(r.paymaster,undefined);
 assert.equal(r.factory,undefined);
 assert.throws(()=>rpcOp(op));
 for(const v of ["0","-1","1.5","01",String(1n<<128n)])assert.throws(()=>creditOp(sender,"7",v));
});
test("withdrawal receipt must match emitter, account, destination and amount",()=>{
 const note={sender,withdrawn:"75"};
 const log=(s=sender,d=sender,n=75n)=>({address:EP,...credit.encodeEventLog(credit.getEvent("Withdrawn"),[s,d,n])});
 verifyWithdrawal([log()],note);
 for(const logs of [[],[log(),log()],[log(other)],[log(sender,other)],[log(sender,sender,74n)],[{...log(),address:other}]])assert.throws(()=>verifyWithdrawal(logs,note));
});
test("credit journals are independent of payment and activation records",()=>{
 const s=storage("7".repeat(64),sender);
 const ids=["activate-"+sender,"op-"+sender+"-1","credit-"+sender+"-1","credit-"+sender+"-2","credit-"+sender+"-2-receipt"];
 assert.equal(new Set(ids.map(s.convert)).size,ids.length);
 assert(ids.every(k=>!s.convert(k).includes(sender)));
});

test("withdrawal checks its reserve independently of the full transfer budget",async()=>{
 const {checkBudget}=await import("./bundler.mjs");
 const funds={total:152072400000000n,deposit:127072400000000n};
 const note={withdrawn:"63072400000000"};
 checkBudget(funds,note);
 assert.throws(()=>checkBudget(funds,{}),/sponsor/);
 assert.throws(()=>checkBudget({...funds,deposit:funds.deposit-1n},note),/changed/);
 assert.throws(()=>checkBudget({...funds,deposit:funds.deposit+1n},note),/changed/);
 assert.throws(()=>checkBudget(funds,{...note,activation:true}));
 assert.throws(()=>checkBudget({deposit:withdrawCap,total:withdrawCap},{withdrawn:"0"}));
 checkBudget({total:76000000000000n},{activation:true});
 assert.throws(()=>checkBudget({total:75999999999999n},{activation:true}),/sponsor/);
 checkBudget({total:225000000000000n},{});
});
