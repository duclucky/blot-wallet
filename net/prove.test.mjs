import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {ethers as E} from "ethers";
import * as X from "./common.mjs";
import {assetOperation,checkAssetLogs} from "./assets.mjs";
import {acl,statement,checkPlan,direction,fact,proveCalls,rising} from "./prove.mjs";
import {STATEMENT} from "./statement.mjs";
import {factory} from "./factory.mjs";
import {impl} from "./factory.mjs";
import {checkedEvents,dropped,parseMoves} from "./inbox.mjs";
import {tag,archiveRPC} from "./policy.mjs";
import {cap} from "./rules.mjs";

const owner="0x"+"12".repeat(32),viewer=E.getAddress("0x"+"33".repeat(20));
const sender=E.getCreate2Address(factory,E.ZeroHash,E.keccak256("0x61004d3d81600a3d39f3363d3d373d3d3d363d73"+impl.slice(2)+"5af43d82803e903d91602b57fd5bf3"+owner.slice(2)));
const pay=n=>({hash:"0x"+E.toBeHex(n,1).slice(2).repeat(32),index:n,handle:"0x"+E.toBeHex(160+n,1).slice(2).repeat(32)});
const plan=(form,floor="0",payments=[pay(1),pay(2)])=>({sender,kind:"prove",to:sender,units:"0",form,floor,viewer,payments,active:true,nonce:"7",chain:97,cap});
const digest=r=>X.digest(assetOperation(r,owner));
const log=(address,abi,name,args)=>({address,...abi.encodeEventLog(name,args)});

test("the wallet signs one exact batch for each kind of proof",()=>{
  // The Rust core rebuilds these from the review alone and must reach the same digests.
  assert.equal(digest(plan("one","0",[pay(1)])),"0x40aba666e8167faaff912ce38f205a766b47a23cadff48b289e4717d674a124b");
  assert.equal(digest(plan("total")),"0xb583405788e7aee4387fc56de0494b650faae3570a4057c0c6cc50f621dfe3cf");
  assert.equal(digest(plan("least","5000000")),"0x9a6440af8c63fd5177ef557a2b287b44e3555bd3526a552b07dc40bc6c68119d");
  assert.deepEqual(proveCalls(plan("total")).map(c=>c[0]),[X.ACL,X.ACL,STATEMENT]);
  assert.deepEqual(proveCalls(plan("one","0",[pay(1)])).map(c=>c[0]),[X.ACL]);
  assert(proveCalls(plan("total")).every(c=>c[1]===0n));
});
test("a proof that could double count, overreach or name no reader is refused",()=>{
  for(const bad of [
    {...plan("total"),payments:[pay(2),pay(1)]},{...plan("total"),payments:[pay(1),pay(1)]},{...plan("total"),payments:[]},
    {...plan("total"),payments:Array.from({length:11},(_,i)=>pay(i+1))},plan("one"),plan("one","5",[pay(1)]),plan("least"),
    plan("least","05"),plan("least",String(1n<<64n)),plan("total","5"),{...plan("total"),viewer:sender},
    {...plan("total"),viewer:E.ZeroAddress},{...plan("total"),active:false},{...plan("total"),units:"1"},
    {...plan("total"),to:viewer},{...plan("total"),cap:"1"},{...plan("all")}
  ])assert.throws(()=>assetOperation(bad,owner));
});
test("the reader's address follows from the wallet seed and the statement",()=>{
  const seed=Buffer.alloc(32,7),refs=[[1,4],[2,5]];
  const h=createHash("sha3-256").update("Blot/proof-link/v1").update(seed).update(Buffer.from([1])).update(Buffer.alloc(8));
  for(const [n,i] of refs)h.update(Buffer.alloc(32,n)).update(Buffer.from([0,i]));
  assert.equal(E.computeAddress("0x"+h.digest("hex")),"0x43c88EEd26d3FD54893cFCBF196b48a6CdD724dd");
});
test("a receipt counts only when this account opened exactly this fact",()=>{
  const one=plan("one","0",[pay(1)]),handle=pay(1).handle,result="0x"+"77".repeat(32);
  const allowed=(caller,account,h)=>log(X.ACL,acl,"Allowed",[caller,account,h]);
  assert.deepEqual(checkAssetLogs([allowed(sender,viewer,handle)],one),{result:handle});
  for(const logs of [[],[allowed(viewer,viewer,handle)],[allowed(sender,sender,handle)],[allowed(sender,viewer,result)],
    [allowed(sender,viewer,handle),allowed(sender,viewer,result)],
    [allowed(sender,viewer,handle),log(X.U,new E.Interface(X.pubABI),"Transfer",[sender,viewer,1])]])
    assert.throws(()=>checkAssetLogs(logs,one));
  const j=plan("least","5000000"),parts=j.payments.map(x=>x.handle);
  const said=(...a)=>log(STATEMENT,statement,"Proof",a),good=[allowed(STATEMENT,STATEMENT,result),allowed(STATEMENT,viewer,result)];
  assert.deepEqual(checkAssetLogs([...good,said(sender,viewer,result,5000000,parts)],j),{result});
  for(const event of [said(viewer,viewer,result,5000000,parts),said(sender,sender,result,5000000,parts),said(sender,viewer,handle,5000000,parts),
    said(sender,viewer,result,5000001,parts),said(sender,viewer,result,0,parts),said(sender,viewer,result,5000000,parts.slice(1))])
    assert.throws(()=>checkAssetLogs([...good,event],j));
  assert.throws(()=>checkAssetLogs(good,j));
  assert.throws(()=>checkAssetLogs([allowed(sender,viewer,handle)],{...j}));
});
test("payments in a proof share one direction and conversions never count",()=>{
  const a="0x"+"aa".repeat(20),b="0x"+"bb".repeat(20);
  assert.equal(direction([{from:a,to:b},{from:sender,to:b}],b),"received");
  assert.equal(direction([{from:b,to:a}],b),"sent");
  for(const rows of [[{from:a,to:b},{from:b,to:a}],[{from:b,to:b}],[{from:E.ZeroAddress,to:b}],[{from:b,to:E.ZeroAddress}]])
    assert.throws(()=>direction(rows,b));
  assert.deepEqual(rising([pay(2),pay(1)]).map(x=>x.index),[1,2]);
  assert.equal(fact("total","0",["4500000","1"]),"4500001");assert.equal(fact("one","0",["0"]),"0");
  assert.equal(fact("least","5",["2","3"]),"1");assert.equal(fact("least","6",["2","3"]),"0");
  checkPlan(plan("total"));
});
const token=new E.Interface(X.tokenABI),blockHash="0x"+"bb".repeat(32);
const raw=n=>({address:X.T,blockHash,blockNumber:"0x1000",transactionHash:"0x"+E.toBeHex(n,1).slice(2).repeat(32),logIndex:E.toQuantity(n),
  ...token.encodeEventLog(token.getEvent("ConfidentialTransfer"),[viewer,sender,pay(n).handle])});
function node(operator,sizes=[],change=x=>x){
  return {operator,async batch(items){
    sizes.push(items.length);tag(archiveRPC[0],"POST",JSON.stringify(items));
    return items.map(({id,method,params})=>({jsonrpc:"2.0",id,result:change(method==="eth_chainId"?"0x61":
      method==="eth_getBlockByNumber"?{number:params[0]==="finalized"?"0x2000":params[0],hash:blockHash}:
      {transactionHash:params[0],blockHash,status:"0x1",logs:[raw(Number("0x"+params[0].slice(2,4)))]},method)}));
  }};
}
test("ten payments are checked on two sources in small batches",async()=>{
  const rows=parseMoves(Array.from({length:10},(_,i)=>raw(i+1)),4096,4096),sizes=[];
  assert.deepEqual(await checkedEvents([node("bnb",sizes),node("publicnode",sizes)],sender,rows),rows);
  assert.deepEqual(sizes.sort((a,b)=>a-b),[4,4,20,20]);
  const pair=change=>[node("bnb"),node("publicnode",[],change)];
  await assert.rejects(checkedEvents([node("bnb"),node("bnb")],sender,rows));
  await assert.rejects(checkedEvents(pair(x=>x),sender,[rows[0],rows[0]]));
  await assert.rejects(checkedEvents(pair(x=>x),factory,rows));
  for(const change of [(x,m)=>m==="eth_getTransactionReceipt"?{...x,status:"0x0"}:x,(x,m)=>m==="eth_getBlockByNumber"?{...x,hash:E.ZeroHash}:x,
    (x,m)=>m==="eth_getTransactionReceipt"?{...x,logs:[]}:x,(x,m)=>m==="eth_chainId"?"0x1":x])
    await assert.rejects(checkedEvents(pair(change),sender,rows));
  await assert.rejects(checkedEvents(pair(x=>x),sender,[{...rows[0],handle:undefined,index:9}]));
});
test("a source that dropped a receipt is told apart from an unknown block",()=>{
  const items=[{id:1,method:"eth_getBlockByNumber"},{id:2,method:"eth_getTransactionReceipt"}],full=[{id:2,result:{}},{id:1,result:{}}];
  assert.equal(dropped(full,items),false);
  assert.equal(dropped([{id:2,result:null},{id:1,result:{}}],items),true);
  assert.equal(dropped([{id:2,result:{}},{id:1,result:null}],items),false);
  assert.equal(dropped({id:1,result:null},null,"eth_getTransactionReceipt"),true);
  assert.equal(dropped({id:1,result:null},null,"eth_getBlockByNumber"),false);
  assert.equal(dropped({id:1,error:{code:4444}},null,"eth_getTransactionReceipt"),false);
});
