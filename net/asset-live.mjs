import {zamaCalls,requireOpen,requester,unwrapAmount} from "./zama-calls.mjs";
import {withPublicAcl,publicAclWindow} from "./acl.mjs";
import {payoutWindows,pairCosts,payoutStatus,verifyRace} from "./adaptive.mjs";
import {ownerToken,ownerHash} from "./owner-deployment.mjs";
import assert from "node:assert/strict";
import {E,X,p,q,ep,sdkFor,client,pq,bulkNodes} from "./runtime.mjs";

import {assetCap,assetOperation,quantity,destination,wrapper,wrapperImpl,usd,registry,slot,checkReserve,findRequest,finalizedAmount} from "./assets.mjs";
import {settlementGate} from "./settlement.mjs";
import {together} from "./parallel.mjs";
import {cap} from "./rules.mjs";
import {walletFunds,available} from "./bundler.mjs";
import {codeHashCall,checkCodeHashes} from "./codehash.mjs";
import {route} from "./link.mjs";
import {has,load,record,assetKeys,submitOp,submitPriority,receipt,encrypt,preparePublicKey,checkChains} from "./network.mjs";
import {confirmed} from "./inbox.mjs";
import {scanNodes} from "./runtime.mjs";
import {STATEMENT,STATEMENT_HASH} from "./statement.mjs";
import {checkPlan,direction,fact,forms,rising} from "./prove.mjs";

const registryImpl="0x611a232746b0fe918f11cb25864d26b18800204c";
const pins=[
 [X.T,X.U,"0x4dd1ec8423d73471628d29a7581964d9133e1b2ba7922f242d2a7466fc61af83","0x30c5c5fee30da7c6725cffb2af65daaa880f21c0cb60d62ad7d8e34ad714ae45"],
 [registry,registryImpl,"0xeaf4f83594315ed385f73c8af34a4946c9afc5eca1c74cac16ad29c6b64a2b48","0x920850b2587f7f8671247c2989a325c68eef1f72b921736f3b7a968f1fce429b"],
 [wrapperImpl,X.U,"0x6d98842582269352d60edda8eb3537701b4efbbfcbbab4b4081e454d0a1908be","0x30c5c5fee30da7c6725cffb2af65daaa880f21c0cb60d62ad7d8e34ad714ae45"]
];
const both=async fn=>{
 const [a,b]=await Promise.all([p,q].map(fn));
 assert.deepEqual(a,b,"conflict");return a;
};
async function inspect(address,kind,to,id,ownerOnly=false,verifiedRequester=null){
 const tokenAddress=ownerOnly?ownerToken:X.T;
 const expected=ownerOnly?[[ownerToken,X.U,ownerHash,pins[0][3]]]:pins;
 const convert=["fund","shield","unshield","finalize"].includes(kind);
 return both(async v=>{
  const coin=new E.Contract(X.U,usd,v),token=new E.Contract(tokenAddress,wrapper,v);
  const reg=new E.Contract(registry,["function getConfidentialTokenAddress(address) view returns(bool,address)"],v);
  const [balance,code,allowance,info,request]=await Promise.all([
   kind==="bnb"?0n:coin.balanceOf(address),
   kind==="bnb"||kind==="usd"?v.getCode(to):"0x",
   kind==="shield"||kind==="fund"?coin.allowance(address,tokenAddress):0n,
   ownerOnly?Promise.all([token.rate(),token.underlying()]):convert?Promise.all([reg.getConfidentialTokenAddress(X.U),token.paused(),token.rate(),token.underlying(),
     ...[X.T,registry].map(a=>v.send("eth_getStorageAt",[a,slot,"latest"]))]):null,
   kind==="finalize"?Promise.all([verifiedRequester??requester(v,tokenAddress,id),unwrapAmount(v,tokenAddress,id)]):null,
   ...expected.slice(0,kind==="bnb"?0:convert?3:1).map(async([a,b,x,y])=>checkCodeHashes(
     await v.send("eth_call",[codeHashCall(a,b),"latest"]),x,y))
  ]);
  if(ownerOnly){
   if(info[0]!==1n||info[1]!==X.U)throw Error("registry");
  }else if(info){
   const [[valid,pair],paused,rate,asset,a,b]=info;
   if(!valid||pair!==X.T||paused||rate!==1n||asset!==X.U||BigInt(a)!==BigInt(wrapperImpl)||BigInt(b)!==BigInt(registryImpl))throw Error("registry");
  }
  if(request && (request[0]!==address||request[1]!==id))throw Error("closedRequest");
  if(allowance!==0n)throw Error("allowance");
  return {balance,contract:code!=="0x",codeHash:E.keccak256(code)};
 });
}
// Indexers supply a hint only. Recheck the receipt independently, including
// the payment event, before reporting a payout or caching its transaction id.
async function payout(sender,handle,block,hint,ownerOnly){
 const tokenAddress=ownerOnly?ownerToken:X.T;
 let hash=hint;
 if(!hash){
  const tip=Math.min(...await Promise.all([p,q].map(v=>v.getBlockNumber())));
  for(const start of payoutWindows(block,tip)){
   if(start>tip)continue;
   const filter={address:tokenAddress,topics:[wrapper.getEvent("UnwrapFinalized").topicHash],
     fromBlock:E.toQuantity(start),toBlock:E.toQuantity(Math.min(start+511,tip))};
   try{
    hash=await Promise.any(bulkNodes.map(async node=>{
      const logs=await node.send("eth_getLogs",[filter]);
      const match=logs.find(l=>l.topics[2]===handle&&!l.removed);
      assert(match&&E.isHexString(match.transactionHash,32));
      return match.transactionHash;
    }));
    break;
   }catch{}
  }
 }
 if(!hash)throw Error("closedRequest");
 return both(async v=>{
   const r=await v.getTransactionReceipt(hash);
   assert(r&&r.hash===hash&&r.status===1&&r.blockNumber>=block);
   const units=finalizedAmount(r.logs,sender,handle,tokenAddress);
   return {hash,block:r.blockNumber,blockHash:r.blockHash,units,handle,to:sender,kind:"payout",...(ownerOnly?{ownerOnly:true}:{})};
 });
}
export function assetHistory(sender){
 const done=new Set();
 const rows=assetKeys(sender).map(key=>{
  const j=load(key),r=has(key+"-receipt")?load(key+"-receipt"):null;
  assert.equal(j.sender,sender);
  if(j.kind==="finalize"&&r&&!r.failed)done.add(String(!!j.ownerOnly)+j.handle);
  const payment=r?.requestId&&has(key+"-payout")?load(key+"-payout"):null;
    const paid=!!payment;
    if(paid)pairCosts(r,payment,null);
  return {failed:!!r?.failed,payout:payment?{block:payment.block,hash:payment.hash}:null,finishId:j.kind==="finalize"?j.handle:undefined,ownerOnly:j.ownerOnly===true,kind:j.kind,to:j.to,nonce:j.nonce,pending:!r,hash:r?.hash,fee:r?.fee,paid,
    ...(j.kind==="prove"?{form:j.form,floor:j.floor,viewer:j.viewer,payments:j.payments}:{}),
    requestId:r?.requestId,resume:!!r?.requestId&&!done.has(String(!!j.ownerOnly)+r.requestId),block:r?.block};
 });
 for(const r of rows){
   if(!r.finishId)continue;
   const request=rows.find(x=>x.requestId===r.finishId&&x.ownerOnly===r.ownerOnly);
   r.outcome=payoutStatus(r,request?.paid);
 }
 return rows;
}
const EMPTY=E.keccak256("0x");
export const sameFact=(a,b)=>a.viewer===b.viewer&&a.form===b.form&&a.floor===b.floor&&
 a.payments.map(x=>x.hash+":"+x.index).join()===b.payments.map(x=>x.hash+":"+x.index).join();
export function assetsSession({state,ask,mark,reveal,access}){
 let draft,priorityCheck;
 // One fact for one reader. Nothing moves, so no token or registry state matters.
 async function prove(t,previous){
  const {address:sender}=t,signing=!!previous;
  let payments=previous?.payments;
  if(!signing){
   const {form,floor,viewer,events}=t;
   assert(forms.includes(form)&&Array.isArray(events));
   mark("proof-payments");
   const [rows,account]=await Promise.all([confirmed([scanNodes,bulkNodes],sender,events),state(t,true)]);
   if(!account.active)throw Error("inactive");
   payments=rising(rows).map(({hash,index,block,handle,from,to})=>({hash,index,block,handle,from,to}));
   direction(payments,sender);
   checkPlan({sender,viewer,form,floor,payments});
  }
  const {form,floor,viewer}=signing?previous:t;
  const [s,funds,ready]=await Promise.all([state(t,true),walletFunds([p,q],sender),both(async v=>{
    const code=form==="one"?EMPTY:E.keccak256(await v.getCode(STATEMENT));
    const acl=X.bindings(v).acl;
    return {code,mine:await Promise.all(payments.map(x=>acl.persistAllowed(x.handle,sender))),
     open:form==="one"&&await acl.persistAllowed(payments[0].handle,viewer)};
   }),available(route)]);
  if(!s.active)throw Error("inactive");
  if(form!=="one"&&ready.code!==STATEMENT_HASH)throw Error("statement");
  assert(ready.mine.every(Boolean));
  const plan={sender,kind:"prove",to:sender,units:"0",form,floor,viewer,payments,active:true,nonce:s.nonce,chain:97,cap};
  // The same fact always has the same reader. Give the link again, without a fee.
  const old=assetHistory(sender).find(r=>r.kind==="prove"&&!r.pending&&!r.failed&&sameFact(r,plan));
  if(!signing&&(ready.open||old))return {existing:true,hash:old?.hash??null,...plan};
  const key="asset-"+sender+"-"+s.nonce;
  if(has(key)||has("op-"+sender+"-"+s.nonce)||has("credit-"+sender+"-"+s.nonce))throw Error("pending");
  checkReserve(plan,funds);
  const op=assetOperation(plan,s.owner),digest=X.digest(op);
  if(signing){
   for(const k of Object.keys(plan))assert.deepEqual(previous[k],plan[k],"changed");
   if(Date.now()>=previous.expires)throw Error("expired");
   assert.equal(previous.digest,digest);
   const signature=(await ask("asset",digest)).signature;
   assert(pq.verify(E.getBytes(signature),E.getBytes(digest),E.getBytes(t.publicKey)));
   op.signature=E.concat([t.publicKey,signature]);
   await submitOp(mark,key,op,{sender,owner:s.owner,nonce:s.nonce,active:true,to:sender,digest,kind:"prove",units:"0",form,floor,viewer,
     payments:payments.map(({hash,index,handle})=>({hash,index,handle}))});
   return receipt(key,mark);
  }
  mark("proof-check");
  const [amounts]=await Promise.all([reveal(t,payments.map(x=>x.handle)),
   both(async v=>{assert.equal(await v.call({from:X.EP,to:sender,data:op.callData,gasLimit:1550000n}),"0x");return true;}),
   ep.getUserOpHash(op).then(onchain=>assert.equal(onchain,digest))]);
  draft={...plan,shown:fact(form,floor,amounts),digest,expires:Date.now()+180000};
  return draft;
 }
 const settlement=settlementGate();
 const acl=publicAclWindow(client,mark);
 return async t=>{
  const {address:sender,action}=t;
  const earlyAcl=acl.take(sender,action==="assetReview"&&t.continuation===true&&t.priority===true?t.handle:null);
  if(action==="assetLog")return {rows:assetHistory(sender)};
  if(action==="assetCheck"){
   const key=assetKeys(sender).find(k=>load(k).nonce===t.nonce);
   if(!key)throw Error("unknown");
   await checkChains();
   const saved=await receipt(key,mark);
   if(saved.kind==="unshield")settlement.remember(sender,saved.requestId,saved.ownerOnly);
   return saved;
  }
  if(action==="findUnwrap"){
   assert(E.isHexString(t.hash,32));
   await checkChains();
   const {handle,block,open,ownerOnly}=await both(async v=>{
    const r=await v.getTransactionReceipt(t.hash);
    assert(r&&r.status===1&&r.hash===t.hash);
    const requests=r.logs.filter(l=>[X.T,ownerToken].includes(l.address)&&l.topics[0]===wrapper.getEvent("UnwrapRequested").topicHash&&l.topics[1]?.toLowerCase()===E.zeroPadValue(sender,32).toLowerCase());
    assert.equal(requests.length,1);
    const tokenAddress=requests[0].address;
    const handle=findRequest(r.logs,sender,undefined,tokenAddress);
    const addr=await requester(v,tokenAddress,handle);
    assert(addr===sender||addr===E.ZeroAddress);
    return {handle,ownerOnly:tokenAddress===ownerToken,block:r.blockNumber,open:addr===sender};
   });
   if(open){settlement.remember(sender,handle,ownerOnly);return {handle,ownerOnly};}
   mark("verify-payout");
   const key=assetKeys(sender).find(k=>has(k+"-receipt")&&load(k+"-receipt").requestId===handle&&!!load(k).ownerOnly===ownerOnly);
   const saved=key&&has(key+"-payout")?load(key+"-payout"):null;
   const result=await payout(sender,handle,block,saved?.hash,ownerOnly);
   if(key){
     const burn=load(key+"-receipt");
     const attempt=assetHistory(sender).find(row=>row.finishId===handle&&row.ownerOnly===ownerOnly);
     if(!attempt||attempt.pending||attempt.failed){
       const fees=pairCosts(burn,result,attempt);
       record(key+"-payout",result);
       return {...result,...fees};
     }
   }
   return result;
  }
  if(action==="assets"){
   const [funds,{balance}]=await Promise.all([walletFunds([p,q],sender),inspect(sender,"assets")]);
   return {native:String(funds.native),deposit:String(funds.deposit),balance:String(balance),cap};
  }
  if(action==="proveReview"){draft=null;return prove(t);}
  const signing=action==="assetSend";
  if(signing)assert.deepEqual(draft,t.review);
  else assert.equal(action,"assetReview");
  const previous=draft,checked=priorityCheck;
  draft=null;priorityCheck=null;
  if(signing&&previous.kind==="prove")return prove(t,previous);
  const {kind,handle,ownerOnly=false}=signing?previous:t;
  assert(typeof ownerOnly==="boolean"&&(!ownerOnly||["shield","unshield","finalize"].includes(kind)));
  const tokenAddress=ownerOnly?ownerToken:X.T;
  const automatic=(signing?previous:t).automatic===true;
  assert(!automatic||kind==="unshield");
  const priority=(signing?previous:t).priority===true;
  const immediate=priority&&kind==="finalize";
  if(kind==="unshield")assert(automatic && priority===!ownerOnly);
  if(t.continuation)assert(kind==="finalize" && priority===!ownerOnly);
  assert(!priority||(!ownerOnly&&((automatic&&kind==="unshield")||(immediate&&(signing||t.continuation===true)))));
  const started=performance.now();
  const scope={...(priority?{priority:true}:{}),...(ownerOnly||automatic||t.continuation||immediate?{ownerOnly}:{}),...(automatic?{automatic:true}:{})};
  if(!["fund","shield","unshield","finalize","usd","bnb"].includes(kind))throw Error("changed");
  if(kind==="finalize")assert(E.isHexString(handle,32)&&handle!==E.ZeroHash);
  const direct=kind==="bnb"||kind==="usd";
  const to=direct?destination(signing?previous.to:t.to,sender):sender;
  const units=signing?previous.units:kind==="finalize"?null:quantity(kind,t.amount);
  mark("asset-checks");
  if(immediate&&signing){
    assert(checked&&checked.digest===previous.digest&&performance.now()-checked.at<=5000,"expired");
  }
  // One in-flight read shared by the state check and the SDK proof gate.
  // A subsequent signature still needs a fresh, exact simulation on both RPCs.
  let open;
  const checkOpen=()=>open??=requireOpen([p,q],tokenAddress,sender,handle);
  const checks=async()=>{
    if(immediate&&signing)return checked.snapshot;
    const result=await Promise.all([state(t,true,tokenAddress),walletFunds([p,q],sender),inspect(sender,kind,to,handle,ownerOnly,kind==="finalize"&&!ownerOnly&&!signing?checkOpen():null),available(route)]);
    if(immediate)mark("priority-state-checked");
    return result;
  };
  // Making money public needs read access and the public key list. Ask for both
  // during the checks. Read access is signed only for a confirmed account.
  let amount;
  const planned=([s,funds,b])=>{
   const {active,nonce}=s;
   if(!active&&["unshield","finalize"].includes(kind))throw Error("inactive");
   if((kind==="usd"||kind==="shield")&&BigInt(units)>b.balance)throw Error("funds");
   const key="asset-"+sender+"-"+nonce;
   if(has(key)||has("op-"+sender+"-"+nonce)||has("credit-"+sender+"-"+nonce)||(!active&&has("activate-"+sender)))throw Error("pending");
   const plan={...scope,sender,kind,to,units,active,nonce,chain:97,cap:assetCap({kind,ownerOnly}),contract:b.contract,codeHash:b.codeHash};
   checkReserve(plan,funds);
   return {key,plan};
  };
  const opening=async()=>{
    void preparePublicKey().catch(()=>{});
    const checked=checks().then(facts=>{
      planned(facts);
      if(facts[0].h===E.ZeroHash)throw Error("empty");
      return facts;
    });
    amount=checked.then(()=>encrypt(sender,units,tokenAddress));
    amount.catch(()=>{}); // Awaited with the balance below.
    return access(t,checked,tokenAddress).catch(async error=>{await amount.catch(()=>{});throw error;});
  };
  const simulate=async payout=>{
   if(immediate){
     // The full call below also checks the payment through the account itself.
     const owner=E.keccak256(t.publicKey),nonce=t.expectedNonce;
     const preview={...scope,sender,kind,to,handle,nonce,active:true,chain:97,cap,...payout};
     const op=assetOperation(preview,owner);
     const intent={sender,handle,nonce,digest:X.digest(op)};
     const at=performance.now();
     mark("priority-preflight");
     const [,block]=await Promise.all([verifyRace(intent,[p,q].map(v=>async()=>{

       const [receiver,amount,n,digest,execution]=await Promise.all([
         requester(v,X.T,handle),unwrapAmount(v,X.T,handle),
         new E.Contract(sender,X.walletABI,v).getNonce(),
         new E.Contract(X.EP,X.epABI,v).getUserOpHash(op),
         v.call({from:X.EP,to:sender,data:op.callData,gasLimit:1550000n})
       ]);
       return {requester:receiver,amount,nonce:String(n),digest,execution};
     })),p.getBlockNumber()]);
     priorityCheck={at,block,digest:intent.digest};
     return;
   }
   const data=zamaCalls.finalize(tokenAddress,handle,payout.units,payout.proof);
   await both(async v=>{assert.equal(await v.call({from:sender,to:tokenAddress,data}),"0x");return true;});
  };
  const [[s,funds,b],payoutPlan]=kind==="finalize"&&!signing
   ? await settlement.prepare(sender,handle,checks,async id=>{
       if(!ownerOnly){
         await checkOpen();
         mark("sdk-request-open");
       }
       mark("public-proof");
       const decrypt=()=>sdkFor().decryption.decryptPublicValuesWithProof([id]);
       return immediate?withPublicAcl(client,id,mark,decrypt,earlyAcl):decrypt();
     },simulate,ownerOnly)
   : [kind==="unshield"&&!signing?await opening():await checks(),null];
  const {active,nonce,owner}=s;
  const {key,plan}=planned([s,funds,b]);
  if(automatic&&!signing){
   const rows=assetHistory(sender);
   const pairs=new Map(rows.filter(r=>r.ownerOnly===ownerOnly&&r.finishId&&r.fee&&!r.failed).map(r=>[r.finishId,r.fee]));
   const old=rows.find(r=>r.ownerOnly===ownerOnly&&r.requestId&&r.fee&&pairs.has(r.requestId));
   // Observed fallback at 0.1 gwei, chain 97, blocks 151566605 and 151566671.
   const estimate=old?BigInt(old.fee)+BigInt(pairs.get(old.requestId)):161788200000000n;
   // The official path can cost only the request fee. Avoid quoting a legacy token fee.
   const prior=rows.find(r=>r.ownerOnly===false&&r.requestId&&r.fee);
   plan.estimate=String(ownerOnly?estimate:BigInt(prior?.fee??92096500000000n));
  }
  if(signing){
   for(const k of Object.keys(plan))assert.equal(previous[k],plan[k],"changed");
   if(kind==="unshield")assert.equal(s.h,previous.source,"changed");
   if(Date.now()>=previous.expires)throw Error("expired");
   const op=assetOperation(previous,owner);
   const digest=X.digest(op);
   assert.equal(previous.digest,digest);
   const signature=(await ask("asset",digest)).signature;
   assert(pq.verify(E.getBytes(signature),E.getBytes(digest),E.getBytes(t.publicKey)));
   op.signature=E.concat([t.publicKey,signature]);
   const meta={...scope,sender,owner,nonce,active,to,digest,kind,units,handle:previous.handle??null};
   const early=immediate?await submitPriority(mark,key,op,meta,checked):await submitOp(mark,key,op,meta,acl.prime);
   const r=early??await receipt(key,mark);
   if(kind==="unshield")settlement.remember(sender,r.requestId,ownerOnly);
   if(kind==="shield"||kind==="fund")await both(async v=>{assert.equal(await new E.Contract(X.U,usd,v).allowance(sender,tokenAddress),0n);return true;});
   return r;
  }
  if(kind==="unshield"){
   if(s.h===E.ZeroHash)throw Error("empty");
   // The same pair a private payment prepares: nothing is offered for approval
   // unless both the balance and the encrypted amount are ready.
   const [[balance],input]=await together([reveal(t,[s.h],null,tokenAddress),amount]);
   if(BigInt(balance)<BigInt(units))throw Error("funds");
   [plan.handle,plan.proof]=input;
   plan.source=s.h;
  }
  if(payoutPlan)Object.assign(plan,payoutPlan);
  const op=assetOperation(plan,owner);
  const digest=X.digest(op);
  if(immediate){
    assert(priorityCheck?.digest===digest&&nonce===t.expectedNonce);
    assert(performance.now()-priorityCheck.at<=5000 && performance.now()-started<=20000,"expired");
    priorityCheck.snapshot=[s,funds,b];
    priorityCheck.funds=funds;
    mark("priority-verified");
  }else assert.equal(await ep.getUserOpHash(op),digest);
  draft={...plan,digest,expires:Date.now()+180000};
  return draft;
 };
}
